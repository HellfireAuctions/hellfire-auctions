// First-order prize wheel (part of rewards; the owner's own store only). A customer's first paid order ever earns one
// spin. The server draws the prize, once, before the wheel moves on the customer's screen, so it can't be cheated.
import crypto from "node:crypto";
import prisma from "./db.server.js";
import { applyPoints, forgetViews, getProgram } from "./rewards.server.js";
import {
  cleanOdds, pickPrize, slices, cleanCode, isFirstOrder, DEFAULT_ODDS, POINTS_PRIZE, CREDIT_PRIZE, PERCENT_PRIZE,
} from "./wheel-core.js";

export const WHEEL_SCOPES = ["write_discounts", "write_orders"];
export const wheelShop = (shop) =>
  String(process.env.CLUB_SHOP || "onlyultrafrags.myshopify.com").toLowerCase() === String(shop || "").toLowerCase();

const gid = (id) => (String(id).startsWith("gid://") ? String(id) : `gid://shopify/Customer/${id}`);
const orderGid = (id) => (String(id).startsWith("gid://") ? String(id) : `gid://shopify/Order/${id}`);

function notify(fn, args) {
  import("./notifications.server.js").then((m) => m[fn](args)).catch((e) => console.error(`[WHEEL] ${fn}`, e?.message || e));
}

export async function getWheel(shop) {
  const row = await prisma.rewardsWheel.findUnique({ where: { shop } });
  return { enabled: Boolean(row?.enabled), odds: cleanOdds(row?.odds || DEFAULT_ODDS), minOrder: Math.max(0, Number(row?.minOrder) || 0) };
}

export async function saveWheel(shop, { enabled, odds, minOrder }) {
  const data = { enabled: Boolean(enabled), odds: cleanOdds(odds), minOrder: Math.min(10000, Math.max(0, Math.round((Number(minOrder) || 0) * 100) / 100)) };
  await prisma.rewardsWheel.upsert({ where: { shop }, create: { shop, ...data }, update: data });
}

export const recentSpins = (shop) => prisma.rewardsSpin.findMany({ where: { shop }, orderBy: { createdAt: "desc" }, take: 25 });

async function adminFor(shop) {
  const { unauthenticated } = await import("./shopify.server.js");
  return (await unauthenticated.admin(shop)).admin;
}

async function gql(admin, query, variables, key) {
  const body = await (await admin.graphql(query, { variables })).json();
  const errs = (body?.errors || []).concat((key && body?.data?.[key]?.userErrors) || []);
  if (errs.length) throw new Error(errs.map((e) => e.message).join("; "));
  return body.data;
}

/** orders/paid: if this is the customer's first order ever, they earn one spin (once per customer, for good). */
export async function offerSpin(shop, order, { admin } = {}) {
  if (!wheelShop(shop) || !order?.customer?.id) return null;
  const wheel = await getWheel(shop);
  if (!wheel.enabled) return null;
  const code = cleanCode(order.confirmation_number);
  const tags = String(order.tags || "");
  const paid = Number(order.subtotal_price ?? order.current_subtotal_price ?? 0);
  if (!code || /Hellfire Club/i.test(tags) || !(paid > 0) || paid < wheel.minOrder) return null;
  const customerId = gid(order.customer.id);
  if (await prisma.rewardsSpin.findUnique({ where: { shop_customerId: { shop, customerId } } })) return null;
  const data = await gql(admin || (await adminFor(shop)), `#graphql
    query FirstOrder($id: ID!) { customer(id: $id) { numberOfOrders orders(first: 5, sortKey: CREATED_AT) { nodes { id } } } }`, { id: customerId });
  const c = data?.customer;
  if (!c || !isFirstOrder({ total: c.numberOfOrders, orderIds: (c.orders?.nodes || []).map((o) => o.id), orderId: order.id })) return null;
  const name = [order.customer.first_name, order.customer.last_name].filter(Boolean).join(" ").trim() || null;
  let spin;
  try {
    spin = await prisma.rewardsSpin.create({
      data: { shop, customerId, code, orderId: orderGid(order.id), orderName: order.name || null, name, email: order.customer.email || order.email || null },
    });
  } catch (e) {
    if (e?.code === "P2002") return null; // Shopify sent it twice
    throw e;
  }
  forgetViews(shop, customerId);
  notify("notifySpinEarned", { shop, spin });
  return spin;
}

export const findSpin = async (shop, code) => {
  const c = cleanCode(code);
  return c && wheelShop(shop) ? prisma.rewardsSpin.findUnique({ where: { shop_code: { shop, code: c } } }) : null;
};

/** The unused spin of a signed-in customer (shown in their Rewards panel). */
export async function waitingSpin(shop, customerId) {
  if (!wheelShop(shop) || !customerId) return null;
  const s = await prisma.rewardsSpin.findUnique({ where: { shop_customerId: { shop, customerId: gid(customerId) } } });
  return s && !s.prize ? { code: s.code } : null;
}

const ORDER = `#graphql
  query SpinOrder($id: ID!) { order(id: $id) { note cancelledAt displayFinancialStatus displayFulfillmentStatus } }`;

/** One tap on the wheel. Returns { ok, prize } where prize may be "again" (tap once more). */
export async function takeSpin(shop, code, { admin, roll } = {}) {
  const spin = await findSpin(shop, code);
  if (!spin) return { ok: false, error: "We couldn't find that spin." };
  if (spin.prize) return { ok: true, prize: spin.prize, already: true, spin };
  admin = admin || (await adminFor(shop));
  const order = (await gql(admin, ORDER, { id: spin.orderId }))?.order;
  if (!order || order.cancelledAt || order.displayFinancialStatus === "REFUNDED") {
    return { ok: false, error: "This order was cancelled or refunded, so its spin is gone too." };
  }
  const wheel = await getWheel(shop);
  const prize = pickPrize(wheel.odds, roll ? roll() : crypto.randomInt(0, 2 ** 32) / 2 ** 32);
  // Claimed in one step: two taps (or two tabs) at once can only ever count as one.
  const took = await prisma.rewardsSpin.updateMany({
    where: { id: spin.id, prize: null, respins: spin.respins },
    data: prize === "again" ? { respins: spin.respins + 1 } : { prize, spunAt: new Date() },
  });
  if (took.count !== 1) {
    const now = await findSpin(shop, code);
    return now?.prize ? { ok: true, prize: now.prize, already: true, spin: now } : { ok: false, error: "One spin at a time! Tap again." };
  }
  if (prize === "again") return { ok: true, prize, spin };
  forgetViews(shop, spin.customerId);
  let done = { delivered: true, detail: null };
  try {
    done = { ...done, ...(await deliver(shop, { ...spin, prize }, admin, order)) };
  } catch (e) {
    console.error("[WHEEL] prize not delivered", JSON.stringify({ shop, order: spin.orderName, prize, error: String(e?.message || e).slice(0, 300) }));
    done = { delivered: false, detail: null };
  }
  const saved = await prisma.rewardsSpin.update({ where: { id: spin.id }, data: { delivered: done.delivered, detail: done.detail } });
  notify("notifySpinPrize", { shop, spin: saved });
  return { ok: true, prize, spin: saved };
}

async function deliver(shop, spin, admin, order) {
  if (spin.prize === "points") {
    await applyPoints(shop, { id: spin.customerId, name: spin.name, email: spin.email }, {
      delta: POINTS_PRIZE, kind: "wheel", refId: spin.customerId, orderId: spin.orderId, note: "Prize wheel: bonus points",
    });
    return {};
  }
  if (spin.prize === "credit") {
    const d = await gql(admin, `#graphql
      mutation SpinCredit($id: ID!, $input: StoreCreditAccountCreditInput!) {
        storeCreditAccountCredit(id: $id, creditInput: $input) { storeCreditAccountTransaction { id } userErrors { field message } } }`,
    { id: spin.customerId, input: { creditAmount: { amount: CREDIT_PRIZE.toFixed(2), currencyCode: "USD" } } }, "storeCreditAccountCredit");
    if (!d?.storeCreditAccountCredit?.storeCreditAccountTransaction) throw new Error("no credit transaction");
    return {};
  }
  if (spin.prize === "percent") {
    const code = `REEF10-${crypto.randomBytes(8).toString("base64").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6)}`;
    await gql(admin, `#graphql
      mutation SpinCode($d: DiscountCodeBasicInput!) { discountCodeBasicCreate(basicCodeDiscount: $d) { codeDiscountNode { id } userErrors { field message } } }`,
    { d: {
      title: `Prize wheel ${spin.orderName || spin.code}`, code, startsAt: new Date(Date.now() - 60000).toISOString(),
      context: { customers: { add: [spin.customerId] } },
      customerGets: { value: { percentage: PERCENT_PRIZE / 100 }, items: { all: true } },
      usageLimit: 1, appliesOncePerCustomer: true,
      combinesWith: { orderDiscounts: false, productDiscounts: false, shippingDiscounts: true },
    } }, "discountCodeBasicCreate");
    return { detail: code };
  }
  // A coral: tag the order and write it in the order's note so it can't be missed while packing.
  const what = spin.prize === "grand" ? "GRAND PRIZE EUPHYLLIA" : "FREE FRAG";
  const shipped = !["UNFULFILLED", "ON_HOLD", "SCHEDULED", "OPEN", "IN_PROGRESS"].includes(order.displayFulfillmentStatus);
  await gql(admin, `#graphql
    mutation SpinTag($id: ID!, $tags: [String!]!) { tagsAdd(id: $id, tags: $tags) { userErrors { field message } } }`,
  { id: spin.orderId, tags: [`WHEEL ${what}`] }, "tagsAdd");
  const line = `PRIZE WHEEL: add ${what} to this order.`;
  await gql(admin, `#graphql
    mutation SpinNote($input: OrderInput!) { orderUpdate(input: $input) { userErrors { field message } } }`,
  { input: { id: spin.orderId, note: [order.note, line].filter(Boolean).join("\n") } }, "orderUpdate");
  return { detail: shipped ? "shipped" : null };
}

/** What the wheel page needs to know. No names, emails or order numbers go to the page. */
export async function wheelView(shop, spin) {
  const [wheel, program] = await Promise.all([getWheel(shop), getProgram(shop)]);
  return {
    slices: slices(wheel.odds).map(({ key, label, win, color, ink, from, size }) => ({ key, label, win, color, ink, from, size })),
    result: spin?.prize ? resultFor(spin, program) : null,
  };
}

export function resultFor(spin, program) {
  const later = "You don't need to do anything else.";
  const say = {
    points: `They're on your account now${program?.pointsPerCredit ? `, worth $${(POINTS_PRIZE / program.pointsPerCredit).toFixed(2)} in store credit` : ""}.`,
    credit: "It's on your account now. Sign in with the same email at checkout and it comes off your next order.",
    percent: spin.detail ? "Your code works once, on anything in the shop. We emailed it to you too." : "We'll email your code to you.",
    frag: spin.detail === "shipped" ? "This order already shipped, so your frag goes in the box with your next order." : `We'll pick one out and pack it with your order. ${later}`,
    grand: spin.detail === "shipped" ? "This order already shipped, so we'll contact you to get your Euphyllia to you." : `Your Euphyllia ships with your order. ${later}`,
  };
  let text = say[spin.prize] || "";
  if (!spin.delivered && ["points", "credit", "percent"].includes(spin.prize)) text = "We're adding it by hand. You'll have it soon.";
  return { prize: spin.prize, text, code: spin.prize === "percent" ? spin.detail : null };
}
