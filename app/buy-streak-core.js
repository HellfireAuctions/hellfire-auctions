// "Buy 5 days in a row, get $5": the pure rules (no database, no Shopify), so they are easy to test.

export const BUY_DEFAULTS = { enabled: true, days: 5, minSpend: 5, credit: 5 };

export function cleanBuy(p = {}) {
  const num = (v, fallback, lo, hi) => (v == null || String(v).trim() === "" || !Number.isFinite(Number(v)) ? fallback : Math.min(hi, Math.max(lo, Number(v))));
  return {
    enabled: p.enabled == null ? BUY_DEFAULTS.enabled : Boolean(p.enabled),
    days: Math.round(num(p.days, BUY_DEFAULTS.days, 2, 14)),
    minSpend: Math.round(num(p.minSpend, BUY_DEFAULTS.minSpend, 0.01, 10000) * 100) / 100,
    credit: Math.round(num(p.credit, BUY_DEFAULTS.credit, 1, 500) * 100) / 100,
  };
}

/** The calendar day in the store's time zone, e.g. "2026-12-25". */
export function storeDay(when = new Date(), zone = "America/New_York") {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(when));
}
export function addDays(day, n) {
  return new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}

/** Days that count: everything bought that day added together reaches the minimum. `orders` is [{ day, amount }]. */
export function goodDays(orders, minSpend) {
  const sum = {};
  for (const o of orders) sum[o.day] = (sum[o.day] || 0) + (Number(o.amount) || 0);
  return Object.keys(sum).filter((d) => Math.round(sum[d] * 100) >= Math.round(minSpend * 100)).sort();
}

/**
 * The first day that completes a new streak and hasn't been paid for, or null. `rewards` are the days earlier streaks
 * were completed: days up to the latest one are used up, and a month pays at most once.
 */
export function streakReached(days, rewards, need) {
  const months = new Set(rewards.map((d) => d.slice(0, 7)));
  const used = rewards.length ? [...rewards].sort().pop() : "";
  let run = 0, before = null;
  for (const d of days) {
    if (d <= used) continue;
    run = before && addDays(before, 1) === d ? run + 1 : 1;
    before = d;
    if (run >= need && !months.has(d.slice(0, 7))) return d;
  }
  return null;
}

/** What the customer sees today. */
export function streakView(days, rewards, rule, today) {
  const used = rewards.length ? [...rewards].sort().pop() : "";
  const have = new Set(days.filter((d) => d > used));
  const doneToday = have.has(today);
  let count = 0;
  for (let d = doneToday ? today : addDays(today, -1); have.has(d); d = addDays(d, -1)) count += 1;
  const earned = rewards.some((d) => d.slice(0, 7) === today.slice(0, 7));
  return { days: rule.days, min: rule.minSpend, credit: rule.credit, count: Math.min(count, rule.days), doneToday, earned, asOf: today };
}
