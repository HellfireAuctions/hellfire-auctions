// "Buy 5 days in a row, get $5 store credit" (part of rewards; the owner's own store only). Every paid order is written
// down under the day it was placed. When a purchase completes the streak, the credit goes on their account by itself.
import prisma from "./db.server.js";
import { activeRewards, forgetViews } from "./rewards.server.js";
import { earnableAmount, refundedAmount } from "./rewards-core.js";
import { cleanBuy, goodDays, storeDay, addDays, streakReached, streakView } from "./buy-streak-core.js";

export const buyStreakShop = (shop) =>
  String(process.env.CLUB_SHOP || "onlyultrafrags.myshopify.com").toLowerCase() === String(shop || "").toLowerCase();
const gid = (id) => (String(id).startsWith("gid://") ? String(id) : `gid://shopify/Customer/${id}`);
const KIND = "buy-streak"; // ledger entry (0 points): refId is customer:month, orderId holds the day it was completed

function notify(fn, args) {
  import("./notifications.server.js").then((m) => m[fn](args)).catch((e) => console.error(`[BUY STREAK] ${fn}`, e?.message || e));
}

export async function getBuyStreak(shop) {
  return cleanBuy((await prisma.rewardsBuyStreak.findUnique({ where: { shop } })) || {});
}
export async function saveBuyStreak(shop, input) {
  const data = cleanBuy(input);
  await prisma.rewardsBuyStreak.upsert({ where: { shop }, create: { shop, ...data }, update: data });
  forgetViews(shop);
}
export const recentBuyStreaks = (shop) => prisma.rewardsLedger.findMany({ where: { shop, kind: KIND }, orderBy: { createdAt: "desc" }, take: 15 });

async function history(shop, customerId) {
  const [orders, paid] = await Promise.all([
    prisma.rewardsBuyDay.findMany({ where: { shop, customerId, day: { gte: addDays(storeDay(), -75) } }, select: { day: true, amount: true } }),
    prisma.rewardsLedger.findMany({ where: { shop, customerId, kind: KIND }, select: { orderId: true } }),
  ]);
  return { orders, rewards: paid.map((r) => r.orderId).filter(Boolean) };
}

/** orders/paid: write the purchase down, and pay the streak if this completes it. */
export async function buyStreakPaid(shop, order, { storeCredit = 0, admin } = {}) {
  if (!buyStreakShop(shop) || !order?.customer?.id || !(await activeRewards(shop))) return null;
  const rule = await getBuyStreak(shop);
  const amount = earnableAmount(order, storeCredit); // items only: no shipping, tax, gift cards or store credit
  if (!rule.enabled || !(amount > 0)) return null;
  const customerId = gid(order.customer.id);
  const row = { shop, customerId, orderId: String(order.id), day: storeDay(order.created_at || order.processed_at || new Date()), amount };
  try {
    await prisma.rewardsBuyDay.create({ data: row });
  } catch (e) {
    if (e?.code !== "P2002") throw e; // Shopify sent it twice: already written down, but still check the streak below
  }
  forgetViews(shop, customerId);
  const { orders, rewards } = await history(shop, customerId);
  const day = streakReached(goodDays(orders, rule.minSpend), rewards, rule.days);
  if (!day) return { recorded: true };
  // Claimed first (one per customer per month, enforced by the database), so nothing can ever pay it twice.
  const refId = `${customerId}:${day.slice(0, 7)}`;
  const note = `Bought ${rule.days} days in a row: $${rule.credit.toFixed(2)} store credit`;
  let claim;
  try {
    claim = await prisma.rewardsLedger.create({ data: { shop, customerId, delta: 0, kind: KIND, refId, orderId: day, amount: rule.credit, note } });
  } catch (e) {
    if (e?.code === "P2002") return { recorded: true };
    throw e;
  }
  const who = { name: [order.customer.first_name, order.customer.last_name].filter(Boolean).join(" ").trim() || null, email: order.customer.email || order.email || null, customerId };
  let delivered = false;
  try {
    await giveCredit(admin || (await adminFor(shop)), customerId, rule.credit, order.currency || "USD");
    delivered = true;
  } catch (e) {
    console.error("[BUY STREAK] credit not added", JSON.stringify({ shop, order: order.name, error: String(e?.message || e).slice(0, 300) }));
    await prisma.rewardsLedger.update({ where: { id: claim.id }, data: { note: `${note} (add by hand)` } });
  }
  forgetViews(shop, customerId);
  notify("notifyBuyStreak", { shop, who, rule, delivered });
  return { recorded: true, rewarded: true, delivered };
}

async function adminFor(shop) {
  const { unauthenticated } = await import("./shopify.server.js");
  return (await unauthenticated.admin(shop)).admin;
}
async function giveCredit(admin, id, dollars, currencyCode) {
  const res = await admin.graphql(`#graphql
    mutation BuyStreakCredit($id: ID!, $input: StoreCreditAccountCreditInput!) {
      storeCreditAccountCredit(id: $id, creditInput: $input) { storeCreditAccountTransaction { id } userErrors { field message } } }`,
  { variables: { id, input: { creditAmount: { amount: dollars.toFixed(2), currencyCode } } } });
  const body = await res.json();
  const errs = (body?.errors || []).concat(body?.data?.storeCreditAccountCredit?.userErrors || []);
  if (errs.length || !body?.data?.storeCreditAccountCredit?.storeCreditAccountTransaction) throw new Error(errs.map((e) => e.message).join("; ") || "no credit transaction");
}

/** refunds/create: refunded money no longer counts for its day. */
export async function buyStreakRefund(shop, refund) {
  if (!buyStreakShop(shop) || !refund?.order_id || !refund?.id) return;
  const row = await prisma.rewardsBuyDay.findUnique({ where: { shop_orderId: { shop, orderId: String(refund.order_id) } } });
  if (!row || row.refunds.includes(String(refund.id))) return; // not ours, or Shopify sent it twice
  await prisma.rewardsBuyDay.update({ where: { id: row.id }, data: { amount: Math.max(0, Math.round((row.amount - refundedAmount(refund)) * 100) / 100), refunds: { push: String(refund.id) } } });
  forgetViews(shop, row.customerId);
}

/** For the Rewards panel and page (signed out: just the offer). */
export async function buyStreakView(shop, customerId) {
  if (!buyStreakShop(shop)) return null;
  const rule = await getBuyStreak(shop);
  if (!rule.enabled) return null;
  const { orders, rewards } = customerId ? await history(shop, gid(customerId)) : { orders: [], rewards: [] };
  return streakView(goodDays(orders, rule.minSpend), rewards, rule, storeDay());
}
