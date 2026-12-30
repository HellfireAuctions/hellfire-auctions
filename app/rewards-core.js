// Rewards (loyalty points): the pure rules. No database, no Shopify calls, so every rule is easy to test.
// Universal: nothing here is specific to one store. Each store sets its own numbers and tier names.

// Tiers are reached by MONEY SPENT on the store over time (goods only: after discounts, no tax, no shipping,
// no gift cards, nothing paid with store credit; refunds come back off). Bonus points never move a tier.
export const DEFAULT_TIERS = [
  { name: "Bronze", minSpend: 0, multiplier: 1, perk: "Points on every order" },
  { name: "Silver", minSpend: 1000, multiplier: 1.25, perk: "1.25x points" },
  { name: "Gold", minSpend: 2000, multiplier: 1.5, perk: "1.5x points" },
];

export const EARN_KINDS = ["order", "win", "streak", "referral", "referral-friend", "signup", "birthday", "share", "review", "adjust"];

/** Share points are paid at most once per customer per day (UTC). This is the ledger key that enforces it. */
export function shareKey(customerId, now = new Date()) {
  return `${customerId}:${now.toISOString().slice(0, 10)}`;
}

/** A friend's referred order must be at least this much (after gift cards and store credit) to pay referral points. */
export const REFERRAL_MIN_ORDER = 10;
/** A birthday must be saved this long before its first bonus, so nobody sets "this month" to grab points. */
export const BIRTHDAY_WAIT_DAYS = 30;

// About what one US dollar is in currencies where one unit is worth much less. Amounts built into the program (cash-in
// buttons, the smallest referral order, a new store's starting numbers) are multiplied by this, so $5 becomes 500 yen.
const SCALES = {
  10: ["MXN", "INR", "PHP", "THB", "TWD", "CZK", "ZAR", "TRY", "UYU", "UAH", "EGP", "DOP", "SEK", "NOK", "DKK", "MDL", "MAD", "HKD", "GTQ", "HNL"],
  100: ["JPY", "HUF", "ISK", "KZT", "PKR", "LKR", "KES", "CRC", "RSD", "JMD", "BDT", "NPR", "AMD", "DZD", "RUB", "XPF"],
  1000: ["KRW", "CLP", "COP", "ARS", "PYG", "NGN", "UGX", "TZS", "XOF", "XAF", "MNT", "MMK"],
  10000: ["VND", "IDR", "LAK", "KHR", "UZS"],
};
const SCALE_OF = Object.fromEntries(Object.entries(SCALES).flatMap(([n, codes]) => codes.map((c) => [c, Number(n)])));
export const moneyScale = (currency) => SCALE_OF[String(currency || "").toUpperCase()] || 1;

/** The numbers a store starts with, sized for its own money. Stores in dollars, euros or pounds get the usual ones. */
export function startingProgram(currency) {
  const p = normalizeProgram({});
  const k = moneyScale(currency);
  if (k === 1) return p;
  for (const key of ["winBonus", "streakBonus", "referralBonus", "friendBonus", "signupBonus", "birthdayBonus", "shareBonus"]) p[key] *= k;
  p.tiers = p.tiers.map((t) => ({ ...t, minSpend: t.minSpend * k, minPoints: t.minPoints * k }));
  return p;
}

function asInt(v, fallback, min = 0, max = 1_000_000) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/**
 * Clean, safe tiers: sorted by money spent, first tier always starts at $0, multipliers kept sane (0.1x to 5x).
 * Tiers saved before tiers went by money use their old "minPoints" as dollars (1 point per $1 was the rule then).
 * minPoints is kept equal to minSpend so older storefront widgets keep drawing the progress bar.
 */
export function normalizeTiers(tiers) {
  const list = (Array.isArray(tiers) && tiers.length ? tiers : DEFAULT_TIERS)
    .filter((t) => t && String(t.name || "").trim())
    .slice(0, 8)
    .map((t) => {
      const minSpend = asInt(t.minSpend ?? t.minPoints, 0, 0, 100_000_000);
      return {
        name: String(t.name).trim().slice(0, 40),
        minSpend,
        minPoints: minSpend,
        multiplier: Math.min(5, Math.max(0.1, Number(t.multiplier) || 1)),
        perk: String(t.perk || "").trim().slice(0, 120),
      };
    })
    .sort((a, b) => a.minSpend - b.minSpend);
  if (!list.length) return normalizeTiers(DEFAULT_TIERS);
  list[0].minSpend = 0;
  list[0].minPoints = 0;
  return list;
}

/** The program's numbers, cleaned. Missing values fall back to the defaults (100 points = $1, so 500 points = $5). */
export function normalizeProgram(p = {}) {
  return {
    enabled: Boolean(p.enabled),
    pointsPerDollar: asInt(p.pointsPerDollar, 1, 0, 100),
    pointsPerCredit: asInt(p.pointsPerCredit, 100, 1, 100_000),
    winBonus: asInt(p.winBonus, 50),
    streakBonus: asInt(p.streakBonus, 200),
    streakWeeks: asInt(p.streakWeeks, 4, 2, 52),
    referralBonus: asInt(p.referralBonus, 100),
    friendBonus: asInt(p.friendBonus, 100),
    signupBonus: asInt(p.signupBonus, 50),
    birthdayBonus: asInt(p.birthdayBonus, 100),
    shareBonus: asInt(p.shareBonus, 5),
    clubMultiplier: Math.min(5, Math.max(1, Number(p.clubMultiplier) || 2)),
    event: normalizeEvent(p),
    reviewBonus: asInt(p.reviewBonus, 25),
    expiryMonths: asInt(p.expiryMonths, 12, 0, 120),
    tiers: normalizeTiers(p.tiers),
  };
}

/**
 * Bonuses that also move a member toward the next tier: things the store can see really happened.
 * Share and referral points don't (they can't be proven the same way), and neither do tier boosts or hand-given points.
 */
export const TIER_BONUS_KINDS = ["signup", "win", "streak", "birthday"];

/**
 * How far a member has come toward tiers, in dollars: money spent plus qualifying bonus points turned into dollars
 * at the base rate (with 1 point per $1, a 50-point welcome bonus counts like $50 spent). Tier boosts never count.
 */
export function tierProgress(lifetimeSpend, tierBonus, program) {
  const ppd = normalizeProgram(program).pointsPerDollar || 1;
  return Math.max(0, (Number(lifetimeSpend) || 0) + (Number(tierBonus) || 0) / ppd);
}

/** The tier for a member who has spent `lifetimeSpend` dollars, the next tier, and the dollars still to go. */
export function tierFor(lifetimeSpend, tiers) {
  const spent = Math.max(0, Number(lifetimeSpend) || 0);
  const list = normalizeTiers(tiers);
  let current = list[0];
  for (const t of list) if (spent >= t.minSpend) current = t;
  const next = list.find((t) => t.minSpend > spent) || null;
  return { tier: current, next, toNext: next ? Math.ceil((next.minSpend - spent) * 100) / 100 : 0 };
}

/** A double-points event, cleaned: null unless it has a start, an end after it, and a multiplier above 1 (max 5x). */
export function normalizeEvent(p = {}) {
  const src = p.event || { name: p.eventName, multiplier: p.eventMultiplier, start: p.eventStart, end: p.eventEnd };
  const start = src.start ? new Date(src.start) : null;
  const end = src.end ? new Date(src.end) : null;
  const multiplier = Math.min(5, Math.max(1, Number(src.multiplier) || 1));
  if (!start || !end || isNaN(start) || isNaN(end) || end <= start || multiplier <= 1) return null;
  return { name: String(src.name || "Double points").trim().slice(0, 40) || "Double points", multiplier, start: start.toISOString(), end: end.toISOString() };
}

/** The event running at `at` (an order's time), or null. */
export function activeEvent(program, at = new Date()) {
  const e = normalizeEvent(program);
  if (!e) return null;
  const t = new Date(at);
  return t >= new Date(e.start) && t < new Date(e.end) ? e : null;
}

/**
 * Points for a paid order. Whole dollars only (no points for cents), times the member's tier multiplier, times a
 * double-points event's multiplier when the order was placed during one.
 */
export function pointsForOrder(amount, program, lifetimeSpend = 0, at = null) {
  const p = normalizeProgram(program);
  const dollars = Math.floor(Math.max(0, Number(amount) || 0));
  const { tier } = tierFor(lifetimeSpend, p.tiers);
  const event = at ? activeEvent(p, at) : null;
  return Math.floor(dollars * p.pointsPerDollar * tier.multiplier * (event ? event.multiplier : 1));
}

/**
 * Calculator for store owners: what a customer who has spent `spend` dollars has earned from orders alone
 * (each dollar at the multiplier of the tier they were in when they spent it), and what it's worth.
 */
export function spendCalculator(spend, program) {
  const p = normalizeProgram(program);
  const total = Math.max(0, Math.floor(Number(spend) || 0));
  let points = 0;
  p.tiers.forEach((t, i) => {
    const end = i + 1 < p.tiers.length ? p.tiers[i + 1].minSpend : Infinity;
    const inTier = Math.max(0, Math.min(total, end) - t.minSpend);
    points += inTier * p.pointsPerDollar * t.multiplier;
  });
  points = Math.floor(points);
  return { spend: total, points, value: pointsValue(points, p), tier: tierFor(total, p.tiers).tier };
}

/**
 * The money in an order that can earn points: the goods (after discounts, before tax and shipping), minus
 * gift cards bought (they earn when they're spent, so buying one never earns twice), minus money paid with
 * store credit (cashed-in rewards never earn again).
 */
export function earnableAmount(order, storeCredit = 0) {
  const subtotal = Number(order?.current_subtotal_price ?? order?.subtotal_price ?? 0) || 0;
  const giftCards = (order?.line_items || [])
    .filter((li) => li && li.gift_card)
    .reduce((sum, li) => sum + (Number(li.price) || 0) * (Number(li.quantity) || 1), 0);
  return Math.max(0, Math.round((subtotal - giftCards - Math.max(0, Number(storeCredit) || 0)) * 100) / 100);
}

/**
 * How much money a refund gave back, however it was paid out (card or store credit). Uses the refunded items;
 * a refund typed in as an amount (no items) falls back to the refund's money movements.
 */
export function refundedAmount(refund) {
  const items = (refund?.refund_line_items || []).reduce((s, li) => s + (Number(li.subtotal) || 0), 0);
  if (items > 0) return Math.round(items * 100) / 100;
  const moved = (refund?.transactions || [])
    .filter((t) => t && (!t.kind || t.kind === "refund") && (!t.status || t.status === "success"))
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  return Math.round(Math.max(0, moved) * 100) / 100;
}

/** Points to take back for a refund: the same share of the order's points as the share of money refunded. */
export function pointsForRefund(refunded, orderTotal, orderPoints) {
  const total = Number(orderTotal) || 0;
  if (total <= 0 || orderPoints <= 0) return 0;
  const share = Math.min(1, Math.max(0, (Number(refunded) || 0) / total));
  return Math.ceil(orderPoints * share);
}

/** Store credit choices a customer can pick, in whole dollars. */
export function creditOptions(points, program, amounts = [1, 2, 5, 10, 25]) {
  const p = normalizeProgram(program);
  return amounts.map((dollars) => {
    const cost = dollars * p.pointsPerCredit;
    return { dollars, cost, affordable: points >= cost, short: Math.max(0, cost - points) };
  });
}

export function pointsValue(points, program) {
  const p = normalizeProgram(program);
  return Math.floor((Math.max(0, points) / p.pointsPerCredit) * 100) / 100;
}

/** ISO week label, e.g. "2026-W49". Weeks start Monday (UTC). */
export function isoWeek(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function weekBefore(label) {
  const [y, w] = label.split("-W").map(Number);
  // Thursday of that week, minus 7 days
  const jan4 = new Date(Date.UTC(y, 0, 4));
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() || 7) - 1) + (w - 1) * 7);
  monday.setUTCDate(monday.getUTCDate() - 7);
  return isoWeek(monday);
}

/**
 * A bid this week. Returns the new streak and whether it just earned the bonus.
 * Several bids in one week count once. Missing a week starts over. Reaching the goal pays out and starts over.
 */
export function updateStreak({ lastBidWeek, streakWeeks }, now, goal) {
  const week = isoWeek(now);
  if (lastBidWeek === week) return { lastBidWeek: week, streakWeeks, earned: false };
  const continues = lastBidWeek && weekBefore(week) === lastBidWeek;
  const streak = (continues ? streakWeeks : 0) + 1;
  if (streak >= goal) return { lastBidWeek: week, streakWeeks: 0, earned: true };
  return { lastBidWeek: week, streakWeeks: streak, earned: false };
}

// ---------- referrals ----------

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L: easy to read out loud

/** A new share code. `random` returns numbers in [0, 1) (tests pass their own). */
export function newReferralCode(random = Math.random, length = 7) {
  let s = "";
  for (let i = 0; i < length; i++) s += CODE_CHARS[Math.floor(random() * CODE_CHARS.length) % CODE_CHARS.length];
  return s;
}

/** A code typed or carried in a link, cleaned; null if it can't be one of ours. */
export function cleanReferralCode(value) {
  const s = String(value || "").trim().toUpperCase();
  return /^[A-Z0-9]{4,12}$/.test(s) ? s : null;
}

/** The referral code an order carries (set on the cart by the share link), if any. */
export function referralFromOrder(order) {
  const attrs = order?.note_attributes || order?.attributes || [];
  const hit = (Array.isArray(attrs) ? attrs : []).find((a) => a && /^_?hf_ref$/i.test(String(a.name || a.key || "")));
  return cleanReferralCode(hit?.value);
}

/**
 * Should this order pay referral points? Both the member who shared and the friend earn, once per friend, ever.
 * Blocks: sharing with yourself (same customer or same email), friends who already ordered, tiny orders.
 */
export function referralDecision({ referrer, friendId, friendEmail, amount, friendOrderedBefore, minOrder = REFERRAL_MIN_ORDER }) {
  if (!referrer) return { ok: false, reason: "unknown code" };
  const tail = (v) => String(v || "").split("/").pop();
  if (tail(referrer.customerId) === tail(friendId)) return { ok: false, reason: "own link" };
  const a = String(referrer.email || "").trim().toLowerCase();
  const b = String(friendEmail || "").trim().toLowerCase();
  if (a && b && a === b) return { ok: false, reason: "same email" };
  if (friendOrderedBefore) return { ok: false, reason: "not a new customer" };
  if (!(Number(amount) >= minOrder)) return { ok: false, reason: "order too small" };
  return { ok: true };
}

// ---------- birthdays ----------

/** "MM-DD" from a month and day, or null if it isn't a real date (Feb 29 allowed). */
export function cleanBirthday(month, day) {
  const m = Math.trunc(Number(month)), d = Math.trunc(Number(day));
  if (!(m >= 1 && m <= 12 && d >= 1)) return null;
  const days = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  if (d > days) return null;
  return `${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Is the birthday bonus due now? In the birthday month, once the birthday has been saved long enough. */
export function birthdayDue({ birthday, birthdaySetAt }, now = new Date()) {
  if (!birthday || !birthdaySetAt) return false;
  const month = Number(String(birthday).slice(0, 2));
  if (month !== now.getUTCMonth() + 1) return false;
  return now - new Date(birthdaySetAt) >= BIRTHDAY_WAIT_DAYS * 86400000;
}

// ---------- tiers and previews ----------

/** The tier reached when lifetime points go from `before` to `after`, or null if no new tier was reached. */
export function tierReached(before, after, tiers) {
  const a = tierFor(Math.max(0, before), tiers).tier;
  const b = tierFor(Math.max(0, after), tiers).tier;
  return b.minPoints > a.minPoints ? b : null;
}

/** "Earn N points" on a product page: the price, at the shopper's own tier. */
export function earnPreview(price, program, lifetimePoints = 0) {
  return pointsForOrder(price, program, lifetimePoints);
}

// ---------- Member auction perks ----------

/** A member's tier position: 0 = the starting tier, 1 = the next one up, and so on. */
export function tierIndex(progressDollars, tiers) {
  const list = normalizeTiers(tiers);
  let i = 0;
  list.forEach((t, k) => { if (Math.max(0, Number(progressDollars) || 0) >= t.minSpend) i = k; });
  return i;
}

/**
 * Can this shopper bid on this auction right now?
 * auction: { minTierRank, earlyTierRank, earlyHours, startsAt, endsAt }; rank: the shopper's tier index (null = no rewards).
 * Returns { ok, early, opensAt, reason: "members" | "early" | "not-started" | "ended" | null }.
 */
export function auctionAccess(auction, rank, now = new Date()) {
  const t = new Date(now).getTime();
  const start = new Date(auction.startsAt).getTime();
  const end = new Date(auction.endsAt).getTime();
  const minRank = Math.max(0, Number(auction.minTierRank) || 0);
  const earlyRank = Math.max(1, Number(auction.earlyTierRank) || 0);
  const hours = Math.max(0, Math.min(168, Number(auction.earlyHours) || 0));
  const myRank = rank == null ? -1 : Number(rank);
  const opensAt = hours > 0 ? start - hours * 3600_000 : start;
  if (t >= end) return { ok: false, early: false, opensAt: new Date(start), reason: "ended" };
  if (minRank > 0 && myRank < minRank) return { ok: false, early: false, opensAt: new Date(start), reason: "members" };
  if (t >= start) return { ok: true, early: false, opensAt: new Date(start), reason: null };
  if (hours > 0 && myRank >= earlyRank && t >= opensAt) return { ok: true, early: true, opensAt: new Date(opensAt), reason: null };
  return { ok: false, early: false, opensAt: new Date(hours > 0 && myRank >= earlyRank ? opensAt : start), reason: hours > 0 && myRank >= earlyRank ? "early" : "not-started" };
}

/** Points auctions bid in whole points: increments are rounded up to whole points. */
export function wholePoints(v) {
  return Math.ceil(Math.round(Number(v || 0) * 100) / 100);
}
