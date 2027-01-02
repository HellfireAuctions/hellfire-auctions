// The first-order prize wheel for every store (Inferno). A new customer's first paid order earns one spin. The prize is
// drawn here, once, before the wheel moves on the customer's screen, so it can't be cheated.
// Hellfire Frags keeps its own reef wheel (wheel.server.js); both keep their spins in the same table.
import crypto from "node:crypto";
import prisma from "./db.server.js";
import { readShopPlan } from "./plans.server.js";
import { activeRewards, applyPoints, forgetViews } from "./rewards.server.js";
import { moneyScale } from "./rewards-core.js";
import { shopCurrency } from "./currency.server.js";
import { cleanCode, isFirstOrder } from "./wheel-core.js";
import { wheelShop as ownWheel } from "./wheel.server.js";
import { CODE_DAYS, isCode, livePrizes, pickFrom, readPrizes, startingPrizes, wheelSlices } from "./store-wheel-core.js";

// Being built: only these stores see it. WHEEL_SHOPS (comma-separated, or "all") replaces the list.
const BETA = "hellfire-auctions-dev.myshopify.com";
export function storeWheelAllowed(shop) {
  const s = String(shop || "").toLowerCase(), list = String(process.env.WHEEL_SHOPS || BETA).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  return Boolean(s) && !ownWheel(s) && (list.includes("all") || list.includes(s));
}
export const storeWheelPaid = async (shop) => Boolean((await readShopPlan(shop)).wheel);

const gid = (id) => (String(id).startsWith("gid://") ? String(id) : `gid://shopify/Customer/${id}`);
const orderGid = (id) => (String(id).startsWith("gid://") ? String(id) : `gid://shopify/Order/${id}`);
const DAY = 864e5;

function tell(fn, args) {
  import("./notifications.server.js").then((m) => m[fn](args)).catch((e) => console.error(`[WHEEL] ${fn}`, e?.message || e));
}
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

// ---------- settings ----------
export async function getStoreWheel(shop) {
  const row = await prisma.rewardsWheel.findUnique({ where: { shop } });
  const saved = readPrizes(row?.prizes);
  return {
    enabled: Boolean(row?.enabled), minOrder: Math.max(0, Number(row?.minOrder) || 0), codeDays: CODE_DAYS.includes(row?.codeDays) ? row.codeDays : 90,
    prizes: saved.prizes || startingPrizes(moneyScale(await shopCurrency(shop))), saved: Boolean(saved.prizes),
  };
}
export async function saveStoreWheel(shop, { enabled, prizes, minOrder, codeDays }) {
  const r = readPrizes(prizes);
  if (r.error) return r;
  const data = {
    enabled: Boolean(enabled), prizes: r.prizes, codeDays: CODE_DAYS.includes(Number(codeDays)) ? Number(codeDays) : 90,
    minOrder: Math.min(10_000_000, Math.max(0, Math.round((Number(minOrder) || 0) * 100) / 100)),
  };
  await prisma.rewardsWheel.upsert({ where: { shop }, create: { shop, ...data }, update: data });
  return { ok: true };
}
export const storeSpins = (shop) => prisma.rewardsSpin.findMany({ where: { shop }, orderBy: { createdAt: "desc" }, take: 25 });

/** The prizes that can really be won right now (points only while Rewards is running). */
const inPlay = async (shop, wheel) => livePrizes(wheel.prizes, { rewards: wheel.prizes.some((p) => p.type === "points") ? Boolean(await activeRewards(shop)) : false });

// ---------- earning a spin ----------
/** orders/paid: the customer's first order ever earns one spin, once per customer, for good. */
export async function offerStoreSpin(shop, order, { admin } = {}) {
  if (!storeWheelAllowed(shop) || !order?.customer?.id || !order.id) return null;
  const wheel = await getStoreWheel(shop);
  if (!wheel.enabled || !(await storeWheelPaid(shop)) || !(await inPlay(shop, wheel)).length) return null;
  const code = cleanCode(order.confirmation_number), paid = Number(order.subtotal_price ?? order.current_subtotal_price ?? 0);
  if (!code || !(paid > 0) || paid < wheel.minOrder) return null;
  const customerId = gid(order.customer.id);
  if (await prisma.rewardsSpin.findUnique({ where: { shop_customerId: { shop, customerId } } })) return null;
  const c = (await gql(admin || (await adminFor(shop)), `#graphql
    query FirstOrder($id: ID!) { customer(id: $id) { numberOfOrders orders(first: 5, sortKey: CREATED_AT) { nodes { id } } } }`, { id: customerId }))?.customer;
  if (!c || !isFirstOrder({ total: c.numberOfOrders, orderIds: (c.orders?.nodes || []).map((o) => o.id), orderId: order.id })) return null;
  let spin;
  try {
    spin = await prisma.rewardsSpin.create({ data: {
      shop, customerId, code, orderId: orderGid(order.id), orderName: order.name || null,
      name: [order.customer.first_name, order.customer.last_name].filter(Boolean).join(" ").trim() || null, email: order.customer.email || order.email || null,
    } });
  } catch (e) {
    if (e?.code === "P2002") return null; // Shopify sent it twice
    throw e;
  }
  forgetViews(shop, customerId);
  tell("notifyStoreSpin", { shop, spin });
  return spin;
}

export const findStoreSpin = async (shop, code) => {
  const c = cleanCode(code);
  return c && storeWheelAllowed(shop) ? prisma.rewardsSpin.findUnique({ where: { shop_code: { shop, code: c } } }) : null;
};
export async function waitingStoreSpin(shop, customerId) {
  if (!storeWheelAllowed(shop) || !customerId) return null;
  const s = await prisma.rewardsSpin.findUnique({ where: { shop_customerId: { shop, customerId: gid(customerId) } } });
  return s && !s.prize ? { code: s.code } : null;
}

// ---------- the page ----------
/** What a won prize looks like to the shopper. No name, email or order number goes to the page. */
export const wonInfo = (spin) => (spin?.prize && spin.prizeInfo ? {
  id: spin.prizeInfo.id, type: spin.prizeInfo.type, value: spin.prizeInfo.value, text: spin.prizeInfo.text, until: spin.prizeInfo.until || null,
  code: isCode(spin.prizeInfo.type) ? spin.detail : null, shipped: spin.detail === "shipped", delivered: spin.delivered,
} : null);

export async function storeWheelView(shop, { spin = null, demo = false } = {}) {
  const wheel = await getStoreWheel(shop), prizes = await inPlay(shop, wheel), list = prizes.length ? prizes : wheel.prizes;
  return {
    demo, code: spin?.code || "", currency: await shopCurrency(shop), info: demo ? null : wonInfo(spin),
    prizes: list.map(({ id, type, value, text }) => ({ id, type, value, text })), slices: wheelSlices(list),
  };
}

// ---------- the spin ----------
const ORDER = `#graphql
  query SpinOrder($id: ID!) { order(id: $id) { note cancelledAt displayFinancialStatus displayFulfillmentStatus } }`;

/** One tap. Returns { ok, info } where info.again means tap once more. */
export async function takeStoreSpin(shop, code, { admin, roll } = {}) {
  const spin = await findStoreSpin(shop, code);
  if (!spin) return { ok: false, error: "We couldn't find that spin." };
  if (spin.prize) return { ok: true, info: wonInfo(spin), spin };
  admin = admin || (await adminFor(shop));
  const order = (await gql(admin, ORDER, { id: spin.orderId }))?.order;
  if (!order || order.cancelledAt || order.displayFinancialStatus === "REFUNDED") return { ok: false, error: "This order was cancelled or refunded, so its spin is gone too." };
  const wheel = await getStoreWheel(shop);
  let prizes = await inPlay(shop, wheel);
  if (!prizes.length) prizes = wheel.prizes.filter((p) => p.type !== "again"); // only points were left: still a prize, given by hand
  if (spin.respins >= 5) prizes = prizes.filter((p) => p.type !== "again"); // nobody spins forever
  const prize = pickFrom(prizes, roll ? roll() : crypto.randomInt(0, 2 ** 32) / 2 ** 32);
  const { id, type, value, text } = prize, until = isCode(type) && wheel.codeDays ? Date.now() + wheel.codeDays * DAY : null;
  // Claimed in one step: two taps (or two tabs) at once can only ever count as one.
  const took = await prisma.rewardsSpin.updateMany({
    where: { id: spin.id, prize: null, respins: spin.respins },
    data: type === "again" ? { respins: spin.respins + 1 } : { prize: id, prizeInfo: { id, type, value, text, until }, spunAt: new Date() },
  });
  if (took.count !== 1) {
    const now = await findStoreSpin(shop, code);
    return now?.prize ? { ok: true, info: wonInfo(now), spin: now } : { ok: false, error: "The wheel got stuck. Your spin is safe, please try again." };
  }
  if (type === "again") return { ok: true, info: { id, type, again: true }, spin };
  forgetViews(shop, spin.customerId);
  let done;
  try {
    done = { delivered: true, detail: null, ...(await deliver(shop, spin, { id, type, value, text, until }, admin, order)) };
  } catch (e) {
    console.error("[WHEEL] prize not delivered", JSON.stringify({ shop, order: spin.orderName, type, error: String(e?.message || e).slice(0, 300) }));
    done = { delivered: false, detail: null };
  }
  const saved = await prisma.rewardsSpin.update({ where: { id: spin.id }, data: done });
  tell("notifyStorePrize", { shop, spin: saved });
  return { ok: true, info: wonInfo(saved), spin: saved };
}

async function deliver(shop, spin, prize, admin, order) {
  if (prize.type === "points") {
    if (!(await activeRewards(shop))) throw new Error("Rewards is off");
    await applyPoints(shop, { id: spin.customerId, name: spin.name, email: spin.email }, { delta: prize.value, kind: "wheel", refId: spin.customerId, orderId: spin.orderId, note: "Prize wheel: bonus points" });
    return {};
  }
  if (prize.type === "credit") {
    const d = await gql(admin, `#graphql
      mutation SpinCredit($id: ID!, $input: StoreCreditAccountCreditInput!) {
        storeCreditAccountCredit(id: $id, creditInput: $input) { storeCreditAccountTransaction { id } userErrors { field message } } }`,
    { id: spin.customerId, input: { creditAmount: { amount: prize.value.toFixed(2), currencyCode: await shopCurrency(shop) } } }, "storeCreditAccountCredit");
    if (!d?.storeCreditAccountCredit?.storeCreditAccountTransaction) throw new Error("no credit transaction");
    return {};
  }
  if (isCode(prize.type)) {
    // Random letters and numbers without the ones people mix up (0/O, 1/I).
    const code = "WIN-" + Array.from({ length: 8 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[crypto.randomInt(32)]).join("");
    const base = {
      title: `Prize wheel ${spin.orderName || spin.code}`, code, startsAt: new Date(Date.now() - 60_000).toISOString(), endsAt: prize.until ? new Date(prize.until).toISOString() : null,
      context: { customers: { add: [spin.customerId] } }, usageLimit: 1, appliesOncePerCustomer: true,
    };
    if (prize.type === "shipping") {
      await gql(admin, `#graphql
        mutation SpinShipping($d: DiscountCodeFreeShippingInput!) { discountCodeFreeShippingCreate(freeShippingCodeDiscount: $d) { codeDiscountNode { id } userErrors { field message } } }`,
      { d: { ...base, destination: { all: true }, combinesWith: { orderDiscounts: true, productDiscounts: true } } }, "discountCodeFreeShippingCreate");
    } else {
      const value = prize.type === "percent" ? { percentage: prize.value / 100 } : { discountAmount: { amount: prize.value.toFixed(2), appliesOnEachItem: false } };
      await gql(admin, `#graphql
        mutation SpinCode($d: DiscountCodeBasicInput!) { discountCodeBasicCreate(basicCodeDiscount: $d) { codeDiscountNode { id } userErrors { field message } } }`,
      { d: { ...base, customerGets: { value, items: { all: true } }, combinesWith: { orderDiscounts: false, productDiscounts: false, shippingDiscounts: true } } }, "discountCodeBasicCreate");
    }
    return { detail: code };
  }
  // A gift: tag the order and write it in the order's note so it can't be missed while packing.
  await gql(admin, `#graphql
    mutation SpinTag($id: ID!, $tags: [String!]!) { tagsAdd(id: $id, tags: $tags) { userErrors { field message } } }`, { id: spin.orderId, tags: ["PRIZE WHEEL"] }, "tagsAdd");
  await gql(admin, `#graphql
    mutation SpinNote($input: OrderInput!) { orderUpdate(input: $input) { userErrors { field message } } }`,
  { input: { id: spin.orderId, note: [order.note, `PRIZE WHEEL: add ${prize.text} to this order.`].filter(Boolean).join("\n") } }, "orderUpdate");
  return { detail: ["UNFULFILLED", "ON_HOLD", "SCHEDULED", "OPEN", "IN_PROGRESS"].includes(order.displayFulfillmentStatus) ? null : "shipped" };
}

/** Privacy: what is kept about one shopper's spin. Erasing it is part of forgetCustomer and forgetShop (rewards.server.js). */
export const spinDataFor = async (shop, customerId) => {
  const s = await prisma.rewardsSpin.findUnique({ where: { shop_customerId: { shop, customerId: gid(customerId) } } });
  return s ? { name: s.name, email: s.email, order: s.orderName, prize: s.prizeInfo?.type || s.prize || null } : null;
};
