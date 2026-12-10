// Rewards (loyalty points): the pure rules. No database, no Shopify calls, so every rule is easy to test.
// Universal: nothing here is specific to one store. Each store sets its own numbers and tier names.

export const DEFAULT_TIERS = [
  { name: "Bronze", minPoints: 0, multiplier: 1, perk: "Points on every order" },
  { name: "Silver", minPoints: 1000, multiplier: 1.25, perk: "1.25x points" },
  { name: "Gold", minPoints: 2000, multiplier: 1.5, perk: "1.5x points" },
];

export const EARN_KINDS = ["order", "win", "streak", "referral", "review", "adjust"];

function asInt(v, fallback, min = 0, max = 1_000_000) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Clean, safe tiers: sorted, first tier always starts at 0, multipliers kept sane (0.1x to 5x). */
export function normalizeTiers(tiers) {
  const list = (Array.isArray(tiers) && tiers.length ? tiers : DEFAULT_TIERS)
    .filter((t) => t && String(t.name || "").trim())
    .slice(0, 8)
    .map((t) => ({
      name: String(t.name).trim().slice(0, 40),
      minPoints: asInt(t.minPoints, 0),
      multiplier: Math.min(5, Math.max(0.1, Number(t.multiplier) || 1)),
      perk: String(t.perk || "").trim().slice(0, 120),
    }))
    .sort((a, b) => a.minPoints - b.minPoints);
  if (!list.length) return DEFAULT_TIERS.map((t) => ({ ...t }));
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
    reviewBonus: asInt(p.reviewBonus, 25),
    expiryMonths: asInt(p.expiryMonths, 12, 0, 120),
    tiers: normalizeTiers(p.tiers),
  };
}

export function tierFor(lifetimePoints, tiers) {
  const list = normalizeTiers(tiers);
  let current = list[0];
  for (const t of list) if (lifetimePoints >= t.minPoints) current = t;
  const next = list.find((t) => t.minPoints > lifetimePoints) || null;
  return { tier: current, next, toNext: next ? next.minPoints - lifetimePoints : 0 };
}

/** Points for a paid order. Whole dollars only (no points for cents), times the member's tier multiplier. */
export function pointsForOrder(amount, program, lifetimePoints = 0) {
  const p = normalizeProgram(program);
  const dollars = Math.floor(Math.max(0, Number(amount) || 0));
  const { tier } = tierFor(lifetimePoints, p.tiers);
  return Math.floor(dollars * p.pointsPerDollar * tier.multiplier);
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
