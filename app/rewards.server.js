// Rewards (loyalty points): the database side. Every change goes through the ledger, one entry per event,
// so a webhook Shopify sends twice can never pay points twice. Off for a store until its owner turns it on.
import prisma from "./db.server.js";
import {
  normalizeProgram, tierFor, pointsForOrder, pointsForRefund, pointsValue, creditOptions, updateStreak, earnableAmount,
  tierReached, newReferralCode, referralFromOrder, referralDecision, cleanBirthday, birthdayDue, refundedAmount, shareKey,
  TIER_BONUS_KINDS, tierProgress, tierIndex, moneyScale, REFERRAL_MIN_ORDER,
} from "./rewards-core.js";
import { readShopPlan } from "./plans.server.js";
import { storeDay } from "./buy-streak-core.js";

const rewardsShopAllowed = (shop) => {
  const list = String(process.env.REWARDS_SHOPS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes("all") || list.includes(String(shop || "").toLowerCase());
};

/** A member's progress toward tiers, in dollars (money spent + qualifying bonuses at the base rate). */
const progressOf = (member, program) => tierProgress(member?.lifetimeSpend || 0, member?.tierBonus || 0, program);

// Emails are loaded only when one is actually sent (keeps this file light and free of import loops).
function notify(fn, args) {
  import("./notifications.server.js")
    .then((m) => (m[fn] ? m[fn](args) : null))
    .catch((e) => console.error(`[REWARDS] ${fn}`, e?.message || e));
}

// The store's own currency, and money written the short way ("$5", "€12.50").
const currencyOf = (shop) => import("./currency.server.js").then((m) => m.shopCurrency(shop)).catch(() => "USD");
export function shortMoney(value, currency = "USD") {
  const v = Number(value) || 0;
  try {
    const whole = Number.isInteger(v) ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {};
    return new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol", ...whole }).format(v);
  } catch {
    return `$${v}`;
  }
}

const gid = (id) => (String(id).startsWith("gid://") ? String(id) : `gid://shopify/Customer/${id}`);

export async function getProgram(shop) {
  const row = await programRow(shop);
  return { ...normalizeProgram(row || {}), look: row?.look || null, exists: Boolean(row), pausedAt: row?.pausedAt || null };
}

export async function saveProgram(shop, input) {
  const { event, ...p } = normalizeProgram(input);
  const data = {
    ...p,
    eventName: event?.name ?? null, eventMultiplier: event?.multiplier ?? 1,
    eventStart: event ? new Date(event.start) : null, eventEnd: event ? new Date(event.end) : null,
    look: input.look ?? undefined,
  };
  const saved = await prisma.rewardsProgram.upsert({ where: { shop }, create: { shop, ...data }, update: data });
  forgetViews(shop);
  return saved;
}

function isDuplicate(e) {
  return e?.code === "P2002";
}

/**
 * Add or remove points once for one event. Returns { applied: false } when that event was already counted.
 * Earned points also count toward the tier; spent or taken-back points only lower the balance.
 */
export async function applyPoints(shop, customer, { delta, kind, refId, note, amount = null, orderId = null, spend = 0 }) {
  delta = Math.trunc(delta);
  spend = Number(spend) || 0; // money spent (+ for a paid order, - for a refund): this is what moves tiers
  if (!delta && !spend) return { applied: false, reason: "zero" };
  const customerId = gid(customer.id);
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.rewardsLedger.create({
        data: { shop, customerId, delta, kind, refId: String(refId), note, amount, orderId: orderId ? String(orderId) : null },
      });
      const member = await tx.rewardsMember.upsert({
        where: { shop_customerId: { shop, customerId } },
        create: { shop, customerId, name: customer.name || null, email: customer.email || null },
        update: {
          ...(customer.name ? { name: customer.name } : {}),
          ...(customer.email ? { email: customer.email } : {}),
        },
      });
      const points = Math.max(0, member.points + delta);
      // Taken-back points (refunds, refunded referrals) also come off the tier progress; spending doesn't.
      const takesBack = kind === "refund" || kind === "referral-undo" || kind === "club-undo";
      const notEarned = kind === "adjust" || kind === "points-auction-refund"; // returned points were never "earned" twice
      const lifetime = member.lifetimePoints + (delta > 0 && !notEarned ? delta : 0) + (takesBack ? delta : 0);
      const program = await tx.rewardsProgram.findUnique({ where: { shop } });
      const spent = Math.max(0, Math.round(((member.lifetimeSpend || 0) + spend) * 100) / 100);
      // Welcome, win, streak and birthday bonuses also move the tier (share/referral/boost/hand-given points don't).
      const bonus = Math.max(0, (member.tierBonus || 0) + (TIER_BONUS_KINDS.includes(kind) && delta > 0 ? delta : 0));
      const before = tierProgress(member.lifetimeSpend || 0, member.tierBonus || 0, program || {});
      const after = tierProgress(spent, bonus, program || {});
      const { tier } = tierFor(after, program?.tiers);
      const reached = after > before ? tierReached(before, after, program?.tiers) : null;
      const updated = await tx.rewardsMember.update({
        where: { id: member.id },
        data: { points, lifetimePoints: Math.max(0, lifetime), lifetimeSpend: spent, tierBonus: bonus, tier: tier.name, lastActivityAt: new Date() },
      });
      return { applied: true, member: updated, reached };
    }, { hfQuiet: true }).then((r) => {
      forgetViews(shop, customerId);
      if (r.reached && r.member?.email) notify("notifyRewardsTier", { shop, member: r.member, tier: r.reached });
      return r;
    });
  } catch (e) {
    if (isDuplicate(e)) return { applied: false, reason: "already counted" };
    throw e;
  }
}

// Every bid asks "does this store have rewards on?": remembered so stores without rewards cost nothing.
// Counts every change, so an answer that was being read while something changed is used once and never remembered.
let changes = 0;
const programCache = new Map();
async function programRow(shop) {
  const hit = programCache.get(shop);
  if (hit && Date.now() - hit.at < VIEW_TTL) return hit.row;
  const before = changes;
  const row = await prisma.rewardsProgram.findUnique({ where: { shop } });
  if (programCache.size > 5000) programCache.clear();
  if (before === changes) programCache.set(shop, { at: Date.now(), row });
  return row;
}

// Rewards comes with the paid plans. Remembered like the settings, and forgotten the moment the plan changes. If the
// plan can't be read this throws: an order's points must wait for a retry, never be skipped as "free plan".
const paidCache = new Map();
export async function rewardsPaid(shop) {
  const hit = paidCache.get(shop);
  if (hit && Date.now() - hit.at < VIEW_TTL) return hit.paid;
  const before = changes;
  const paid = Boolean((await readShopPlan(shop)).rewards);
  if (paidCache.size > 5000) paidCache.clear();
  if (before === changes) paidCache.set(shop, { at: Date.now(), paid });
  return paid;
}

async function activeProgram(shop) {
  const row = await programRow(shop);
  return row?.enabled && (await rewardsPaid(shop)) ? normalizeProgram(row) : null;
}

/**
 * Rewards just stopped (turned off, or the store went back to the free plan) or started again. While it is stopped
 * nobody can earn or spend, so the time doesn't count toward points expiring: when it starts again, every member's
 * last activity moves forward by as long as it was stopped. Balances and tiers are never touched.
 */
export async function syncRewardsPause(shop, now = new Date()) {
  paidCache.delete(shop);
  forgetViews(shop);
  const row = await prisma.rewardsProgram.findUnique({ where: { shop } });
  if (!row) return null;
  const running = row.enabled && (await rewardsPaid(shop));
  if (!running) {
    if (row.pausedAt) return "paused";
    await prisma.rewardsProgram.updateMany({ where: { shop, pausedAt: null }, data: { pausedAt: now } });
    forgetViews(shop);
    return "paused";
  }
  if (!row.pausedAt) return "running";
  const away = now.getTime() - new Date(row.pausedAt).getTime();
  await prisma.$transaction(async (tx) => {
    const mine = await tx.rewardsProgram.updateMany({ where: { shop, pausedAt: row.pausedAt }, data: { pausedAt: null } });
    if (mine.count !== 1 || !(away > 0)) return; // another request already started it again
    await tx.$executeRaw`UPDATE "RewardsMember" SET "lastActivityAt" = "lastActivityAt" + (${away}::double precision * interval '1 millisecond') WHERE "shop" = ${shop}`;
  }, { hfQuiet: true });
  forgetViews(shop);
  return "resumed";
}

/** The store's rewards settings when rewards are on, otherwise null. */
export const activeRewards = (shop) => activeProgram(shop);

function customerFromOrder(order) {
  const c = order?.customer;
  if (!c?.id) return null;
  const name = [c.first_name, c.last_name].filter(Boolean).join(" ").trim();
  return { id: c.id, name: name || null, email: c.email || order.email || null };
}

/**
 * Points of members with no activity for the store's expiry period are taken back (0 months = never).
 * Runs at most once a day per store, piggybacking on order notifications, so no timer wakes the database.
 */
const lastExpiry = new Map();
export async function expireInactive(shop, program, now = new Date(), force = false) {
  if (!program?.expiryMonths) return 0;
  const today = now.toISOString().slice(0, 10);
  if (!force && lastExpiry.get(shop) === today) return 0;
  lastExpiry.set(shop, today);
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - program.expiryMonths);
  const stale = await prisma.rewardsMember.findMany({
    where: { shop, points: { gt: 0 }, lastActivityAt: { lt: cutoff } }, select: { customerId: true, points: true }, take: 500,
  });
  for (const m of stale) {
    await applyPoints(shop, { id: m.customerId }, {
      delta: -m.points, kind: "expire", refId: `${m.customerId}:${today}`, note: `Expired after ${program.expiryMonths} months without activity`,
    });
  }
  await warnExpiring(shop, program, now, cutoff).catch((e) => console.error("[REWARDS] expiry warning", e?.message || e));
  return stale.length;
}

/** Points that will expire within 14 days: email the member once (a 0-point ledger note stops repeats). */
async function warnExpiring(shop, program, now, cutoff) {
  const soon = new Date(cutoff.getTime() + 14 * 86400000);
  const members = await prisma.rewardsMember.findMany({
    where: { shop, points: { gt: 0 }, email: { not: null }, lastActivityAt: { gte: cutoff, lt: soon } }, take: 200,
  });
  for (const m of members) {
    const expires = new Date(m.lastActivityAt);
    expires.setMonth(expires.getMonth() + program.expiryMonths);
    try {
      await prisma.rewardsLedger.create({
        data: { shop, customerId: m.customerId, delta: 0, kind: "expiry-notice", refId: `${m.customerId}:${m.lastActivityAt.toISOString().slice(0, 10)}`, note: "Expiry reminder sent" },
      });
    } catch (e) {
      if (isDuplicate(e)) continue; // already told about this date
      throw e;
    }
    notify("notifyRewardsExpiring", { shop, member: m, expires, value: pointsValue(m.points, program) });
  }
}

/** Welcome bonus: once per customer, the first time they show up as a member. */
async function welcome(shop, customer, program) {
  if (!program.signupBonus || !customer?.id) return { applied: false };
  const had = await prisma.rewardsLedger.findUnique({ where: { shop_kind_refId: { shop, kind: "signup", refId: gid(customer.id) } } });
  if (had) return { applied: false, reason: "already welcomed" };
  return applyPoints(shop, customer, { delta: program.signupBonus, kind: "signup", refId: gid(customer.id), note: "Welcome bonus" });
}

/** Birthday bonus: once a year, in the birthday month (birthday saved at least 30 days earlier). */
async function birthdayBonus(shop, customer, member, program, now = new Date()) {
  if (!program.birthdayBonus || !member || !birthdayDue(member, now)) return { applied: false };
  return applyPoints(shop, customer, {
    delta: program.birthdayBonus, kind: "birthday", refId: `${gid(customer.id)}:${now.getUTCFullYear()}`, note: "Happy birthday!",
  });
}

/** The member's share code, made the first time it's needed. */
async function referralCodeFor(shop, member) {
  if (member.referralCode) return member.referralCode;
  for (let i = 0; i < 5; i++) {
    try {
      const saved = await prisma.rewardsMember.update({ where: { id: member.id }, data: { referralCode: newReferralCode() } });
      return saved.referralCode;
    } catch (e) {
      if (!isDuplicate(e)) throw e; // a code clash: try another
    }
  }
  return null;
}

/**
 * The customer shared the store (Facebook, or the phone's share menu: Instagram, TikTok, texts...). Social apps don't
 * tell us whether a post really went up, so this pays on the share itself, small and at most once a day.
 */
export async function claimShare(shop, customerId, now = new Date()) {
  const program = await activeProgram(shop);
  if (!program) return { ok: false, error: "Rewards are off for this store." };
  if (!program.shareBonus) return { ok: false, error: "Sharing doesn't earn points here." };
  const id = gid(customerId);
  const r = await applyPoints(shop, { id }, { delta: program.shareBonus, kind: "share", refId: shareKey(id, now), note: "Shared the store" });
  if (!r.applied) return { ok: false, already: true, error: "You've already earned today's share points. Come back tomorrow!" };
  return { ok: true, points: r.member.points, earned: program.shareBonus };
}

const FIND_CUSTOMER = `#graphql
query FindCustomer($q: String!) {
  customers(first: 2, query: $q) { nodes { id email firstName lastName } }
}`;

const purchaseMoney = async (shop, value) => {
  const { formatMoney } = await import("./currency.server.js");
  return formatMoney(value, await currencyOf(shop));
};

/**
 * The store owner adds or removes points by hand (giveaways, fixes), or records a purchase made off the site.
 * Hand-given points never move a tier; an off-site purchase earns at the customer's tier rate and counts toward
 * their tier, like an online order. Every entry is in the ledger with the owner's note.
 */
export async function manualAdjust(shop, admin, { email, points, purchase, note }) {
  const program = await getProgram(shop);
  const clean = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return { ok: false, error: "Enter the customer's email address." };
  const pts = Math.trunc(Number(points) || 0);
  const spent = Math.round(Math.max(0, Number(purchase) || 0) * 100) / 100;
  if (!pts && !spent) return { ok: false, error: "Enter points to add or remove, or an off-site purchase amount." };
  if (Math.abs(pts) > 1_000_000 || spent > 1_000_000) return { ok: false, error: "That number is too big." };
  const res = await admin.graphql(FIND_CUSTOMER, { variables: { q: `email:"${clean.replace(/"/g, "")}"` } });
  const found = ((await res.json())?.data?.customers?.nodes || []).find((c) => String(c.email || "").toLowerCase() === clean);
  if (!found) return { ok: false, error: `No customer with the email ${clean} in your store. They need a customer account first.` };
  const customer = { id: found.id, email: found.email, name: [found.firstName, found.lastName].filter(Boolean).join(" ") || null };
  const why = String(note || "").trim().slice(0, 80);
  const ref = `${found.id}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  let earned = 0;
  if (spent) {
    const member = await prisma.rewardsMember.findUnique({ where: { shop_customerId: { shop, customerId: found.id } } });
    earned = pointsForOrder(spent, program, progressOf(member, program), new Date());
    const r = await applyPoints(shop, customer, {
      delta: earned, kind: "manual-purchase", refId: ref, amount: spent, spend: spent,
      note: why || `In-person purchase (${await purchaseMoney(shop, spent)})`,
    });
    if (!r.applied) return { ok: false, error: "That wasn't saved. Please try again." };
  }
  if (pts) {
    const r = await applyPoints(shop, customer, { delta: pts, kind: "adjust", refId: `${ref}:pts`, note: why || (pts > 0 ? "Bonus points" : "Points removed") });
    if (!r.applied) return { ok: false, error: "That wasn't saved. Please try again." };
  }
  const member = await prisma.rewardsMember.findUnique({ where: { shop_customerId: { shop, customerId: found.id } } });
  return { ok: true, who: customer.name || customer.email, added: pts, earned, spent, balance: member?.points || 0 };
}

/**
 * Only the store owner can change a birthday once it's saved. The bonus still pays at most once a calendar year
 * (its ledger key is the year), so a change can never pay twice in the same year.
 */
export async function ownerSetBirthday(shop, admin, { email, month, day }) {
  const birthday = cleanBirthday(month, day);
  if (!birthday) return { ok: false, error: "Pick a real date." };
  const clean = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return { ok: false, error: "Enter the customer's email address." };
  const res = await admin.graphql(FIND_CUSTOMER, { variables: { q: `email:"${clean.replace(/"/g, "")}"` } });
  const found = ((await res.json())?.data?.customers?.nodes || []).find((c) => String(c.email || "").toLowerCase() === clean);
  if (!found) return { ok: false, error: `No customer with the email ${clean} in your store.` };
  const member = await prisma.rewardsMember.upsert({
    where: { shop_customerId: { shop, customerId: found.id } },
    create: { shop, customerId: found.id, email: found.email }, update: {},
  });
  // Owner-approved: no 30-day wait (the once-a-year limit still applies).
  const setAt = new Date(Date.now() - 31 * 86400000);
  await prisma.rewardsMember.update({ where: { id: member.id }, data: { birthday, birthdaySetAt: setAt } });
  forgetViews(shop, found.id);
  return { ok: true, who: [found.firstName, found.lastName].filter(Boolean).join(" ") || found.email, birthday, before: member.birthday };
}

/** Saved once by the customer. Changing it later isn't allowed (so it can't be moved to collect twice). */
export async function setBirthday(shop, customerId, month, day) {
  if (!(await activeProgram(shop))) return { ok: false, error: "Rewards are off for this store." };
  const birthday = cleanBirthday(month, day);
  if (!birthday) return { ok: false, error: "Pick a real date." };
  const id = gid(customerId);
  const member = await prisma.rewardsMember.upsert({
    where: { shop_customerId: { shop, customerId: id } }, create: { shop, customerId: id }, update: {},
  });
  if (member.birthday) return { ok: false, error: "Your birthday is already saved." };
  await prisma.rewardsMember.update({ where: { id: member.id }, data: { birthday, birthdaySetAt: new Date() } });
  forgetViews(shop, id);
  return { ok: true, birthday };
}

/** A friend's first order came in through a member's share link: both earn (once per friend, ever). */
async function payReferral(shop, order, customer, amount, program) {
  const code = referralFromOrder(order);
  if (!code || (!program.referralBonus && !program.friendBonus)) return null;
  const referrer = await prisma.rewardsMember.findUnique({ where: { shop_referralCode: { shop, referralCode: code } } });
  const earlier = await prisma.rewardsLedger.count({
    where: { shop, customerId: gid(customer.id), kind: "order", NOT: { refId: String(order.id) } },
  });
  const decision = referralDecision({ referrer, friendId: customer.id, friendEmail: customer.email, amount, friendOrderedBefore: earlier > 0, minOrder: REFERRAL_MIN_ORDER * moneyScale(order.currency) });
  if (!decision.ok) {
    console.log("[REWARDS] referral not paid", JSON.stringify({ shop, order: order.id, reason: decision.reason }));
    return decision;
  }
  const friendKey = gid(customer.id);
  if (program.friendBonus) {
    await applyPoints(shop, customer, { delta: program.friendBonus, kind: "referral-friend", refId: friendKey, orderId: order.id, note: "Referral bonus: welcome!" });
  }
  if (program.referralBonus) {
    await applyPoints(shop, { id: referrer.customerId }, {
      delta: program.referralBonus, kind: "referral", refId: friendKey, orderId: order.id,
      note: `Referral: ${customer.name ? customer.name.split(" ")[0] : "a friend"} placed their first order`,
    });
  }
  return decision;
}

/** orders/paid webhook: points for the goods (after discounts, before tax and shipping). */
export async function onOrderPaid(shop, order, { storeCredit = 0 } = {}) {
  const program = await activeProgram(shop);
  if (program) await expireInactive(shop, program).catch((e) => console.error("[REWARDS] expiry", e?.message || e));
  const customer = customerFromOrder(order);
  if (!program || !customer) return { applied: false, reason: program ? "guest checkout" : "rewards off" };
  await welcome(shop, customer, program);
  await claimPending(shop, customer).catch((e) => console.error("[REWARDS] club claim", e?.message || e));
  const member = await prisma.rewardsMember.findUnique({ where: { shop_customerId: { shop, customerId: gid(customer.id) } } });
  // Gift cards bought and money paid with store credit (cashed-in rewards) never earn points.
  const amount = earnableAmount(order, storeCredit);
  // Placed during a double-points event? The order's own time decides, not when the payment came through.
  const delta = pointsForOrder(amount, program, progressOf(member, program), order.created_at || order.processed_at || new Date());
  const result = await applyPoints(shop, customer, { delta, kind: "order", refId: order.id, amount, spend: amount, note: `Order ${order.name || order.id}` });
  await payReferral(shop, order, customer, amount, program).catch((e) => console.error("[REWARDS] referral", e?.message || e));
  await birthdayBonus(shop, customer, member, program).catch((e) => console.error("[REWARDS] birthday", e?.message || e));
  // Auction win bonus is paid when the win is PAID FOR (an unpaid win earns nothing). Every auction has its own product.
  const productIds = [...new Set((order.line_items || []).map((li) => li.product_id).filter(Boolean).map(String))];
  if (productIds.length && program.winBonus) {
    const won = await prisma.auction.findMany({
      where: { shop, pointsOnly: false, productId: { in: productIds.flatMap((id) => [id, `gid://shopify/Product/${id}`]) } },
      select: { id: true, title: true, winnerId: true },
    });
    const tail = (v) => String(v || "").split("/").pop();
    for (const a of won) {
      if (tail(a.winnerId) !== tail(customer.id)) continue;
      await applyPoints(shop, customer, { delta: program.winBonus, kind: "win", refId: a.id, note: `Won ${a.title || "an auction"}` });
    }
  }
  return result;
}

/** refunds/create webhook: take back the share of points the refunded money earned. */
export async function onRefund(shop, refund) {
  const orderId = refund?.order_id;
  if (!orderId) return { applied: false, reason: "no order" };
  const earned = await prisma.rewardsLedger.findUnique({ where: { shop_kind_refId: { shop, kind: "order", refId: String(orderId) } } });
  if (!earned) return { applied: false, reason: "order earned no points" };
  const refunded = refundedAmount(refund); // to the card or as store credit: either way the points come off
  const before = await prisma.rewardsLedger.aggregate({
    where: { shop, kind: "refund", orderId: String(orderId) }, _sum: { delta: true },
  });
  const left = earned.delta + (before._sum.delta || 0); // points from this order not yet taken back
  const back = Math.min(left, pointsForRefund(refunded, earned.amount || refunded, earned.delta));
  const result = await applyPoints(shop, { id: earned.customerId }, {
    delta: -back, kind: "refund", refId: refund.id, orderId, amount: refunded, note: `Refund on order ${orderId}`,
    spend: -Math.min(refunded, earned.amount || refunded), // refunded money no longer counts toward tiers
  });
  await undoReferralIfFullyRefunded(shop, earned, orderId).catch((e) => console.error("[REWARDS] referral undo", e?.message || e));
  return result;
}

/** A referred friend's first order was refunded in full: the referral points it paid (to both people) come back off. */
async function undoReferralIfFullyRefunded(shop, earned, orderId) {
  const paid = await prisma.rewardsLedger.findMany({ where: { shop, orderId: String(orderId), kind: { in: ["referral", "referral-friend"] } } });
  if (!paid.length) return;
  const refunds = await prisma.rewardsLedger.aggregate({ where: { shop, kind: "refund", orderId: String(orderId) }, _sum: { amount: true } });
  if ((refunds._sum.amount || 0) < (earned.amount || 0) - 0.01) return; // only a part was refunded
  for (const p of paid) {
    await applyPoints(shop, { id: p.customerId }, {
      delta: -p.delta, kind: "referral-undo", refId: p.id, orderId, note: "Referral order was refunded",
    });
  }
}

/** An auction was won (called by the auction app itself). */
export async function onAuctionWin(shop, customer, auctionId) {
  const program = await activeProgram(shop);
  if (!program || !customer?.id || !program.winBonus) return { applied: false };
  return applyPoints(shop, customer, { delta: program.winBonus, kind: "win", refId: auctionId, note: "Auction win" });
}

/** A bid was placed: keep the weekly streak and pay the bonus when it reaches the goal. */
export async function onBid(shop, customer, now = new Date()) {
  const program = await activeProgram(shop);
  if (!program || !customer?.id) return { applied: false };
  const customerId = gid(customer.id);
  const member = await prisma.rewardsMember.upsert({
    where: { shop_customerId: { shop, customerId } },
    create: { shop, customerId, name: customer.name || null, email: customer.email || null },
    update: {},
  });
  const s = updateStreak(member, now, program.streakWeeks);
  if (s.lastBidWeek === member.lastBidWeek && s.streakWeeks === member.streakWeeks) return { applied: false };
  await prisma.rewardsMember.update({ where: { id: member.id }, data: { lastBidWeek: s.lastBidWeek, streakWeeks: s.streakWeeks } });
  forgetViews(shop, customerId);
  if (!s.earned || !program.streakBonus) return { applied: false, streak: s.streakWeeks };
  return applyPoints(shop, customer, { delta: program.streakBonus, kind: "streak", refId: `${customerId}:${s.lastBidWeek}`, note: `${program.streakWeeks}-week bid streak` });
}

// The rewards button can show on every page of a store, so answers are kept in memory (one server) and only
// re-read when points or settings actually change. Shoppers browsing must not keep the database awake.
const viewCache = new Map(); // key -> { at, value }
// Every change to points, settings, plan or waiting Club points goes through this server and calls forgetViews, so an answer
// is good for hours. (It used to be re-read every 10 minutes, which woke the database day and night for nothing.)
const VIEW_TTL = 6 * 60 * 60_000;
const SHORT_TTL = 10 * 60_000;
/** How long a shopper's answer may be reused: shorter when something in it depends on the clock or could not be read. */
export function viewGoodUntil(value, at = Date.now(), shaky = false) {
  if (shaky || value?.held > 0) return at + SHORT_TTL; // points held by an auction are let go when it ends
  let until = at + VIEW_TTL;
  for (const edge of [value?.event?.start, value?.event?.end]) {
    const t = edge ? new Date(edge).getTime() : 0;
    if (t > at && t < until) until = t; // a double-points event starts and stops on time
  }
  return until;
}
export function forgetViews(shop, customerId) {
  changes += 1;
  if (!customerId) programCache.delete(shop);
  const pre = shop + "|";
  for (const k of viewCache.keys()) {
    if (customerId ? k === pre + gid(customerId) : k.startsWith(pre)) viewCache.delete(k);
  }
}

/** What the customer's Rewards panel shows (remembered until it changes). */
export async function memberView(shop, customerId) {
  const key = `${shop}|${customerId ? gid(customerId) : "-"}`;
  const hit = viewCache.get(key);
  // (a remembered buying streak is only good until midnight)
  if (hit && Date.now() < hit.until && (!hit.value.buy || hit.value.buy.asOf === storeDay())) return hit.value;
  const trouble = { any: false };
  const before = changes;
  const value = await readMemberView(shop, customerId, trouble);
  if (viewCache.size > 5000) viewCache.clear();
  if (before === changes) viewCache.set(key, { until: viewGoodUntil(value, Date.now(), trouble.any), value });
  return value;
}

async function readMemberView(shop, customerId, trouble = {}) {
  const program = await getProgram(shop);
  if (!program.enabled || !(await rewardsPaid(shop))) return { enabled: false };
  expireInactive(shop, program).catch((e) => console.error("[REWARDS] expiry", e?.message || e)); // at most once a day
  let member = null;
  if (customerId) {
    const customer = { id: customerId };
    await welcome(shop, customer, program).catch((e) => { trouble.any = true; console.error("[REWARDS] welcome", e?.message || e); });
    if (await hasPending(shop).catch(() => { trouble.any = true; return false; })) {
      const who = member?.email ? { email: member.email } : await customerEmail(shop, customerId).catch(() => { trouble.any = true; return null; });
      if (who?.email) await claimPending(shop, { id: customerId, email: who.email, name: who.name }).catch((e) => { trouble.any = true; console.error("[REWARDS] club claim", e?.message || e); });
    }
    member = await prisma.rewardsMember.findUnique({ where: { shop_customerId: { shop, customerId: gid(customerId) } } });
    if (member) {
      const paid = await birthdayBonus(shop, customer, member, program).catch(() => { trouble.any = true; return { applied: false }; });
      if (paid.applied) member = paid.member;
      member.referralCode = await referralCodeFor(shop, member).catch(() => member.referralCode);
    }
  }
  const points = member?.points || 0;
  const scale = moneyScale(await currencyOf(shop));
  const held = member ? await pointsHeld(shop, customerId).catch(() => { trouble.any = true; return 0; }) : 0;
  const t = tierFor(progressOf(member, program), program.tiers);
  const history = member
    ? await prisma.rewardsLedger.findMany({ where: { shop, customerId: member.customerId, NOT: { delta: 0 } }, orderBy: { createdAt: "desc" }, take: 10 })
    : [];
  return {
    enabled: true,
    signedIn: Boolean(customerId),
    points,
    held, // points set aside for points auctions this shopper is winning
    firstName: String(member?.name || "").trim().split(/\s+/)[0] || null,
    value: pointsValue(points, program),
    tier: t.tier, next: t.next, toNext: t.toNext,
    // Shown to shoppers as points at the base rate (tier boosts don't count toward tiers).
    toNextPoints: t.next ? Math.ceil(t.toNext * program.pointsPerDollar) : 0,
    streak: { weeks: member?.streakWeeks || 0, goal: program.streakWeeks, bonus: program.streakBonus },
    earn: {
      perDollar: program.pointsPerDollar, win: program.winBonus, streak: program.streakBonus,
      referral: program.referralBonus, friend: program.friendBonus, signup: program.signupBonus,
      birthday: program.birthdayBonus, share: program.shareBonus, review: program.reviewBonus,
    },
    multiplier: t.tier.multiplier,
    // A double-points event shown to shoppers while it runs (or coming up within a week, so they can plan).
    event: (() => {
      const e = program.event;
      if (!e) return null;
      const now = Date.now(), start = new Date(e.start).getTime(), end = new Date(e.end).getTime();
      if (now >= end || start - now > 7 * 86400000) return null;
      return { ...e, live: now >= start };
    })(),
    // The owner's Hellfire Club (only on the store it's linked to): a "Join the Club" card on the rewards page.
    club: String(process.env.CLUB_SHOP || "onlyultrafrags.myshopify.com").toLowerCase() === shop.toLowerCase() && process.env.CLUB_SECRET
      ? {
          url: process.env.CLUB_URL || "https://live.hellfirefrags.com/", multiplier: program.clubMultiplier || 2,
          // The owner's own mascot, served by the app (not part of the theme extension other stores get).
          mascot: `${String(process.env.SHOPIFY_APP_URL || "https://hellfire-auctions.onrender.com").replace(/\/$/, "")}/hellfire-mascot.webp`,
        }
      : null,
    referral: member?.referralCode ? { code: member.referralCode, bonus: program.referralBonus, friend: program.friendBonus } : null,
    birthday: member ? { saved: Boolean(member.birthday), bonus: program.birthdayBonus } : null,
    tiers: program.tiers,
    options: creditOptions(points, program, [1, 2, 5, 10, 25].map((v) => v * scale)),
    pointsPerCredit: program.pointsPerCredit,
    look: program.look,
    // Buy 5 days in a row, get $5 (the owner's store only)
    buy: await import("./buy-streak.server.js").then((m) => m.buyStreakView(shop, customerId)).catch((e) => { trouble.any = true; console.error("[BUY STREAK] view", e?.message || e); return null; }),
    // A first-order prize wheel spin this shopper hasn't used yet (the owner's store only)
    spin: customerId ? await import("./wheel.server.js").then((m) => m.waitingSpin(shop, customerId)).then(async (s) => s || (await import("./store-wheel.server.js")).waitingStoreSpin(shop, customerId)).catch(() => { trouble.any = true; return null; }) : null,
    history: history.map((h) => ({ delta: h.delta, kind: h.kind, note: h.note, at: h.createdAt })),
  };
}

const CREDIT = `#graphql
mutation Credit($id: ID!, $input: StoreCreditAccountCreditInput!) {
  storeCreditAccountCredit(id: $id, creditInput: $input) {
    storeCreditAccountTransaction { amount { amount currencyCode } }
    userErrors { field message }
  }
}`;

/**
 * Turn points into real Shopify store credit. Points come off first (so a double-click can't spend them twice);
 * if Shopify refuses, they are put straight back.
 */
export async function redeem({ shop, customerId, dollars, currency, admin, requestId }) {
  const program = await getProgram(shop);
  if (!program.enabled || !(await rewardsPaid(shop))) return { ok: false, error: "Rewards are off for this store." };
  dollars = Math.trunc(Number(dollars));
  if (!(dollars >= 1 && dollars <= 500 * moneyScale(currency))) return { ok: false, error: "Pick an amount." };
  const cost = dollars * program.pointsPerCredit;
  const id = gid(customerId);
  const member = await prisma.rewardsMember.findUnique({ where: { shop_customerId: { shop, customerId: id } } });
  if (!member || member.points < cost) return { ok: false, error: "Not enough points yet." };
  const held = await pointsHeld(shop, customerId);
  if (member.points - held < cost) return { ok: false, error: `${held.toLocaleString("en-US")} of your points are held for auctions you're winning.` };
  const ref = requestId || `${id}:${Date.now()}`;
  const took = await applyPoints(shop, { id }, { delta: -cost, kind: "redeem", refId: ref, amount: dollars, note: `${shortMoney(dollars, currency || "USD")} store credit` });
  if (!took.applied) return { ok: false, error: "Already done." };
  try {
    const res = await admin.graphql(CREDIT, {
      variables: { id, input: { creditAmount: { amount: dollars.toFixed(2), currencyCode: currency || "USD" } } },
    });
    const body = await res.json();
    const errs = body?.data?.storeCreditAccountCredit?.userErrors || body?.errors || [];
    if (errs.length) throw new Error(errs.map((e) => e.message).join("; "));
    return { ok: true, dollars, points: took.member.points };
  } catch (e) {
    await applyPoints(shop, { id }, { delta: cost, kind: "adjust", refId: `undo:${ref}`, note: "Credit failed; points returned" });
    return { ok: false, error: "Couldn't add the credit right now. Your points are safe." , detail: String(e.message || e) };
  }
}

/** Privacy: Shopify asks the app to forget a customer (customers/redact) or a whole store (shop/redact). */
export async function forgetCustomer(shop, customerId) {
  const id = gid(customerId);
  await prisma.$transaction([
    prisma.rewardsLedger.deleteMany({ where: { shop, customerId: id } }),
    prisma.rewardsMember.deleteMany({ where: { shop, customerId: id } }),
    prisma.rewardsSpin.deleteMany({ where: { shop, customerId: id } }),
    prisma.rewardsBuyDay.deleteMany({ where: { shop, customerId: id } }),
  ], { hfQuiet: true });
  forgetViews(shop, id);
}

export async function forgetShop(shop) {
  await prisma.$transaction([
    prisma.rewardsLedger.deleteMany({ where: { shop } }),
    prisma.rewardsMember.deleteMany({ where: { shop } }),
    prisma.rewardsProgram.deleteMany({ where: { shop } }),
    prisma.rewardsSpin.deleteMany({ where: { shop } }),
    prisma.rewardsBuyDay.deleteMany({ where: { shop } }),
    prisma.rewardsBuyStreak.deleteMany({ where: { shop } }),
    prisma.rewardsWheel.deleteMany({ where: { shop } }),
  ], { hfQuiet: true });
  forgetViews(shop);
}

/** Privacy: what the app holds about one customer (customers/data_request). */
export async function customerData(shop, customerId) {
  const id = gid(customerId);
  const member = await prisma.rewardsMember.findUnique({ where: { shop_customerId: { shop, customerId: id } } });
  const ledger = member ? await prisma.rewardsLedger.findMany({ where: { shop, customerId: id }, orderBy: { createdAt: "asc" } }) : [];
  const spin = member ? await prisma.rewardsSpin.findUnique({ where: { shop_customerId: { shop, customerId: id } } }) : null;
  if (spin) ledger.push({ delta: 0, kind: "wheel-spin", note: `First-order prize wheel: ${spin.prize || "not spun yet"}`, createdAt: spin.spunAt || spin.createdAt });
  return { member, ledger };
}

// ---------- Member auction perks: members-only auctions, early access, auctions bid in points ----------

const ACTIVE_STATES = ["UPCOMING", "LIVE", "SETTLING", "SETTLEMENT_RETRY"];
const tailId = (v) => String(v || "").split("/").pop();

/**
 * Points this shopper has set aside: the current price of every points auction they lead (still running or
 * waiting to settle), so the same points can't win two auctions or be cashed in while they're winning one.
 */
export async function pointsHeld(shop, customerId, exceptAuctionId = null) {
  const me = tailId(customerId);
  const mine = await prisma.bid.findMany({
    where: {
      bidderId: { in: [me, gid(me)] },
      auction: { shop, pointsOnly: true, status: { in: ACTIVE_STATES }, ...(exceptAuctionId ? { id: { not: exceptAuctionId } } : {}) },
    },
    select: { auctionId: true },
  });
  let held = 0;
  for (const { auctionId } of mine) {
    const top = await prisma.bid.findFirst({ where: { auctionId }, orderBy: [{ maxBid: "desc" }, { createdAt: "asc" }], select: { bidderId: true } });
    if (tailId(top?.bidderId) !== me) continue;
    const a = await prisma.auction.findUnique({ where: { id: auctionId }, select: { currentBid: true } });
    held += Math.ceil(Number(a?.currentBid || 0));
  }
  return held;
}

/**
 * Where a shopper stands for member auction perks. null when the store doesn't run rewards
 * (then members-only and early-access settings are simply ignored, so nobody is ever locked out by mistake).
 */
export async function auctionMember(shop, customerId) {
  if (!rewardsShopAllowed(shop)) return null;
  const program = await activeProgram(shop);
  if (!program) return null;
  const member = customerId
    ? await prisma.rewardsMember.findUnique({ where: { shop_customerId: { shop, customerId: gid(customerId) } } })
    : null;
  const tiers = program.tiers;
  return {
    signedIn: Boolean(customerId),
    rank: customerId ? tierIndex(progressOf(member, program), tiers) : null,
    points: member?.points || 0,
    tiers,
  };
}

/** The tier names an owner can pick from for auctions (null when rewards are off for the store). */
export async function auctionTierNames(shop) {
  if (!rewardsShopAllowed(shop)) return null;
  const program = await activeProgram(shop);
  return program ? program.tiers.map((t) => t.name) : null;
}

/** A points auction was won: its price comes off the winner's points (once per winner, however often this runs). */
export async function chargeAuctionPoints(auction, winnerId) {
  const price = Math.ceil(Number(auction.currentBid || 0));
  if (!(price > 0)) return { applied: false };
  const member = await prisma.rewardsMember.findUnique({ where: { shop_customerId: { shop: auction.shop, customerId: gid(winnerId) } } });
  const r = await applyPoints(auction.shop, { id: winnerId }, {
    delta: -price, kind: "points-auction", refId: `${auction.id}:${tailId(winnerId)}`, amount: price, note: `Won "${auction.title}"`,
  });
  if (r.applied && (member?.points || 0) < price) {
    console.error("[REWARDS] points auction winner was short", JSON.stringify({ auctionId: auction.id, price, had: member?.points || 0 }));
  }
  return r;
}

/** A points-auction sale was cancelled (unpaid, or passed to the next bidder): the winner gets their points back. */
export async function refundAuctionPoints(auction, winnerId) {
  if (!auction?.pointsOnly || !winnerId) return { applied: false };
  const ref = `${auction.id}:${tailId(winnerId)}`;
  const charged = await prisma.rewardsLedger.findUnique({ where: { shop_kind_refId: { shop: auction.shop, kind: "points-auction", refId: ref } } });
  if (!charged) return { applied: false };
  return applyPoints(auction.shop, { id: winnerId }, {
    delta: -charged.delta, kind: "points-auction-refund", refId: ref, note: `Points returned: "${auction.title}" sale cancelled`,
  });
}

// ---------- Hellfire Club: the owner's Cash App sales earn points in their store's rewards ----------
// The Club tells this app (signed, server to server) when the host marks an order paid or takes that back.
// Only the buyer's email, name and the amount for the goods come over; nothing about the sale goes to Shopify.
// The buyer is matched to their store account by email; with no account yet, the points wait and land
// automatically once an account with that email shows up.

const cleanEmail = (e) => String(e || "").trim().toLowerCase();

async function findCustomerByEmail(shop, email) {
  const member = await prisma.rewardsMember.findFirst({ where: { shop, email: { equals: email, mode: "insensitive" } } });
  if (member) return { id: member.customerId, email: member.email, name: member.name };
  const { unauthenticated } = await import("./shopify.server.js");
  const { admin } = await unauthenticated.admin(shop);
  const res = await admin.graphql(FIND_CUSTOMER, { variables: { q: `email:"${email.replace(/"/g, "")}"` } });
  const found = ((await res.json())?.data?.customers?.nodes || []).find((c) => cleanEmail(c.email) === email);
  return found ? { id: found.id, email: found.email, name: [found.firstName, found.lastName].filter(Boolean).join(" ") || null } : null;
}

/** Points for a Club order: the tier boost applies, times the Club bonus (2x by default). Double-points events don't stack. */
async function clubPoints(shop, customerId, amount, program) {
  const member = customerId ? await prisma.rewardsMember.findUnique({ where: { shop_customerId: { shop, customerId: gid(customerId) } } }) : null;
  return Math.floor(pointsForOrder(amount, program, progressOf(member, program), null) * (program.clubMultiplier || 2));
}

/**
 * A Club order was marked paid (action "paid") or un-paid/cancelled after being paid (action "undo").
 * Safe to send twice: an order earns once per time it is paid, and is taken back once per time it is undone.
 */
export async function onClubOrder(shop, { orderId, email, name, amount, action }) {
  const program = await activeProgram(shop);
  if (!program) return { ok: false, reason: "rewards off" };
  email = cleanEmail(email);
  amount = Math.round(Math.max(0, Number(amount) || 0) * 100) / 100;
  const tag = `club:${orderId}`;
  if (!orderId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, reason: "bad order" };

  const paid = await prisma.rewardsLedger.findMany({ where: { shop, orderId: tag, kind: "club" }, orderBy: { createdAt: "asc" } });
  const undone = await prisma.rewardsLedger.count({ where: { shop, orderId: tag, kind: "club-undo" } });
  const waiting = await prisma.rewardsPending.findMany({ where: { shop, kind: "club", refId: { startsWith: `${tag}:` }, claimedAt: null } });
  const rounds = paid.length + waiting.length; // how many times this order has been paid so far

  if (action === "paid") {
    if (paid.length > undone || waiting.length) return { ok: true, already: true };
    if (!(amount > 0)) return { ok: true, reason: "nothing to earn" };
    const refId = `${tag}:${rounds + 1}`;
    const customer = await findCustomerByEmail(shop, email);
    if (!customer) {
      await prisma.rewardsPending.create({ data: { shop, email, name: name || null, kind: "club", refId, amount, note: `Hellfire Club order #${orderId}` } }).catch((e) => { if (!isDuplicate(e)) throw e; });
      pendingCount.delete(shop);
      forgetViews(shop); // the shopper's next look at their rewards picks these points up
      return { ok: true, waiting: true };
    }
    const delta = await clubPoints(shop, customer.id, amount, program);
    const r = await applyPoints(shop, customer, { delta, kind: "club", refId, orderId: tag, amount, spend: amount, note: `Hellfire Club order #${orderId}` });
    return { ok: true, earned: r.applied ? delta : 0 };
  }

  if (action === "undo") {
    if (waiting.length) {
      await prisma.rewardsPending.deleteMany({ where: { id: { in: waiting.map((w) => w.id) } } });
      pendingCount.delete(shop);
      return { ok: true, removed: true };
    }
    if (paid.length <= undone) return { ok: true, already: true };
    const last = paid[paid.length - 1];
    const r = await applyPoints(shop, { id: last.customerId }, {
      delta: -last.delta, kind: "club-undo", refId: `${tag}:${undone + 1}`, orderId: tag, amount: last.amount,
      spend: -(last.amount || 0), note: `Hellfire Club order #${orderId} no longer paid`,
    });
    return { ok: true, takenBack: r.applied ? last.delta : 0 };
  }
  return { ok: false, reason: "unknown action" };
}

// Whether a store has any waiting Club points at all (asked on panel views, so it is remembered for a minute).
const pendingCount = new Map();
async function hasPending(shop) {
  const hit = pendingCount.get(shop);
  if (hit && Date.now() - hit.at < 60_000) return hit.n > 0;
  const n = await prisma.rewardsPending.count({ where: { shop, claimedAt: null } });
  pendingCount.set(shop, { at: Date.now(), n });
  return n > 0;
}

/** A customer with waiting Club points showed up (store order, or opened their rewards): the points land now. */
export async function claimPending(shop, customer) {
  const email = cleanEmail(customer?.email);
  if (!email || !customer?.id || !(await hasPending(shop))) return 0;
  const program = await activeProgram(shop);
  if (!program) return 0;
  const rows = await prisma.rewardsPending.findMany({ where: { shop, email, claimedAt: null }, orderBy: { createdAt: "asc" } });
  let total = 0;
  for (const p of rows) {
    const took = await prisma.rewardsPending.updateMany({ where: { id: p.id, claimedAt: null }, data: { claimedAt: new Date() } });
    if (took.count !== 1) continue; // claimed by another request
    const delta = await clubPoints(shop, customer.id, p.amount, program);
    const r = await applyPoints(shop, customer, { delta, kind: "club", refId: p.refId, orderId: p.refId.replace(/:\d+$/, ""), amount: p.amount, spend: p.amount, note: p.note });
    if (r.applied) total += delta;
  }
  pendingCount.delete(shop);
  return total;
}

/** The signed-in shopper's email, asked of Shopify only when the store has waiting Club points. */
async function customerEmail(shop, customerId) {
  const { unauthenticated } = await import("./shopify.server.js");
  const { admin } = await unauthenticated.admin(shop);
  const res = await admin.graphql(`#graphql
    query CustomerEmail($id: ID!) { customer(id: $id) { email firstName lastName } }`, { variables: { id: gid(customerId) } });
  const c = (await res.json())?.data?.customer;
  return c ? { email: c.email, name: [c.firstName, c.lastName].filter(Boolean).join(" ") || null } : null;
}
