// First-order prize wheel: the pure rules (no database, no Shopify), so they are easy to test.

export const PRIZES = [
  { key: "points", label: "250 points", win: "250 bonus points", color: "#0e7c86", ink: "#ffffff" },
  { key: "percent", label: "%10 off", win: "%10 off your next order", color: "#ffd23f", ink: "#3a2500" },
  { key: "frag", label: "Free frag", win: "a free frag", color: "#e8432e", ink: "#ffffff" },
  { key: "again", label: "Spin again", win: "another spin", color: "#ffffff", ink: "#123238" },
  { key: "credit", label: "$5 credit", win: "$5 store credit", color: "#ff8a2b", ink: "#331400" },
  { key: "grand", label: "EUPHYLLIA", win: "the grand prize: a Euphyllia", color: "#5b2a86", ink: "#ffe27a" },
];
export const POINTS_PRIZE = 250, CREDIT_PRIZE = 5, PERCENT_PRIZE = 10;
export const DEFAULT_ODDS = { points: 28, percent: 24, frag: 18, again: 14, credit: 14, grand: 2 };

/** Chances out of 100 kept as plain weights: 0 to 1000 each. A wheel needs at least one real prize on it. */
export function cleanOdds(input) {
  const out = {};
  for (const p of PRIZES) {
    const v = Number(input?.[p.key]);
    out[p.key] = input?.[p.key] != null && String(input[p.key]).trim() !== "" && Number.isFinite(v) ? Math.min(1000, Math.max(0, Math.round(v * 10) / 10)) : DEFAULT_ODDS[p.key];
  }
  const real = PRIZES.reduce((s, p) => s + (p.key === "again" ? 0 : out[p.key]), 0);
  return real > 0 ? out : { ...DEFAULT_ODDS };
}

/** The wheel as drawn: every slice is exactly as wide as its real chance. */
export function slices(odds) {
  const o = cleanOdds(odds);
  const total = PRIZES.reduce((s, p) => s + o[p.key], 0);
  let at = 0;
  return PRIZES.filter((p) => o[p.key] > 0).map((p) => {
    const size = (o[p.key] / total) * 360;
    const s = { ...p, from: at, size, chance: o[p.key] / total };
    at += size;
    return s;
  });
}

/**
 * The same chances cut into more, smaller slices so the wheel looks full (a prize's slices still add up to exactly its
 * chance). The grand prize always stays in one piece, at the top.
 */
export function segments(odds) {
  const left = slices(odds).map((s) => ({ key: s.key, chance: s.chance, parts: s.key === "grand" ? 1 : Math.max(1, Math.round(s.chance / 0.09)), used: 0 }));
  const order = [];
  const grand = left.find((s) => s.key === "grand");
  if (grand) { order.push(grand); grand.used = 1; }
  for (let round = 0; round < 12; round++) for (const s of left) if (s.used < s.parts) { s.used += 1; order.push(s); }
  let at = 0;
  return order.map((s) => { const size = (s.chance / s.parts) * 360; const out = { key: s.key, from: at, size }; at += size; return out; });
}

/** `roll` is a number from 0 up to (not including) 1. */
export function pickPrize(odds, roll) {
  const list = slices(odds);
  const deg = roll * 360;
  return (list.find((s) => deg >= s.from && deg < s.from + s.size) || list[list.length - 1]).key;
}

export const prizeOf = (key) => PRIZES.find((p) => p.key === key) || null;

/** Shopify's confirmation number, e.g. XPAV284CT. */
export function cleanCode(v) {
  const c = String(v || "").trim().replace(/^#/, "").toUpperCase();
  return /^[A-Z0-9]{6,20}$/.test(c) ? c : null;
}

/** Is this the customer's first order ever? Shopify only shows recent orders, so the total is checked against them. */
export function isFirstOrder({ total, orderIds, orderId }) {
  const tail = (v) => String(v || "").split("/").pop();
  const n = Number(total);
  if (n === 1) return true;
  return n > 1 && n === orderIds.length && tail(orderIds[0]) === tail(orderId);
}
