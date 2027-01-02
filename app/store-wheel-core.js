// The first-order prize wheel for every store: the pure rules (no database, no Shopify). Each store picks its own prizes.
// (Hellfire Frags' own reef wheel is separate and stays as it is: see wheel-core.js.)

export const PRIZE_TYPES = {
  percent: { name: "Percent off", unit: "%", min: 1, max: 100, whole: false },
  amount: { name: "Money off", unit: "money", min: 0.01, max: 1000000 },
  shipping: { name: "Free shipping" },
  credit: { name: "Store credit", unit: "money", min: 0.01, max: 1000000 },
  points: { name: "Rewards points", unit: "points", min: 1, max: 1000000, whole: true },
  gift: { name: "Free gift", text: true },
  again: { name: "Spin again" },
};
export const MIN_PRIZES = 2, MAX_PRIZES = 8;
export const CODE_DAYS = [0, 30, 60, 90, 180, 365]; // 0 = never expires
const CODES = ["percent", "amount", "shipping"];
export const isCode = (type) => CODES.includes(type);

const clean = (v, max) => String(v ?? "").replace(/[\p{Cc}\p{Cf}<>]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();

/** What a new store starts with, sized for its own money (`scale`: 1 for dollars, 100 for yen). */
export const startingPrizes = (scale = 1) => [
  { id: "p1", type: "percent", value: 10, text: "", odds: 40 },
  { id: "p2", type: "shipping", value: null, text: "", odds: 25 },
  { id: "p3", type: "amount", value: 5 * scale, text: "", odds: 20 },
  { id: "p4", type: "percent", value: 20, text: "", odds: 10 },
  { id: "p5", type: "gift", value: null, text: "Mystery gift", odds: 5 },
];

/** The owner's list, checked. Returns { prizes } or { error } in plain words. */
export function readPrizes(input) {
  const list = Array.isArray(input) ? input : [];
  if (list.length > MAX_PRIZES) return { error: `A wheel holds up to ${MAX_PRIZES} prizes.` };
  const prizes = [], used = new Set();
  for (const p of list) {
    const kind = PRIZE_TYPES[p?.type];
    if (!kind) return { error: "Pick what kind of prize each one is." };
    const odds = Math.round(Number(p.odds) * 10) / 10;
    if (!(odds > 0) || odds > 1000) return { error: "How often each prize comes up has to be a number from 0.1 to 1000." };
    let value = null, text = "";
    if (kind.unit) {
      value = Math.round(Number(p.value) * 100) / 100;
      if (kind.whole) value = Math.round(value);
      if (!(value >= kind.min) || value > kind.max) return { error: kind.unit === "%" ? "A percent off has to be from 1 to 100." : `Fill in how much for "${kind.name}".` };
    }
    if (kind.text) {
      text = clean(p.text, 40);
      if (!text) return { error: "Say what the free gift is." };
    }
    let id = /^[a-z0-9]{1,12}$/.test(p.id || "") && !used.has(p.id) ? p.id : "";
    for (let i = 1; !id; i++) if (!used.has("p" + i) && !list.some((x) => x?.id === "p" + i)) id = "p" + i;
    used.add(id);
    prizes.push({ id, type: p.type, value, text, odds });
  }
  if (prizes.filter((p) => p.type !== "again").length < MIN_PRIZES) return { error: `Put at least ${MIN_PRIZES} prizes on the wheel, not counting Spin again.` };
  if (prizes.filter((p) => p.type === "again").length > 1) return { error: "Spin again can only be on the wheel once." };
  const all = prizes.reduce((s, p) => s + p.odds, 0), again = prizes.find((p) => p.type === "again");
  if (again && again.odds / all > 0.5) return { error: "Spin again can't come up more than half the time." };
  return { prizes };
}

/** Points can only be a prize while the store's Rewards is running. */
export function livePrizes(prizes, { rewards = false } = {}) {
  const list = prizes.filter((p) => p.type !== "points" || rewards);
  return list.some((p) => p.type !== "again") ? list : [];
}
export const chances = (prizes) => { const all = prizes.reduce((s, p) => s + p.odds, 0) || 1; return prizes.map((p) => p.odds / all); };

/** `roll` is a number from 0 up to (not including) 1. */
export function pickFrom(prizes, roll) {
  let at = 0;
  const share = chances(prizes);
  for (let i = 0; i < prizes.length; i++) { at += share[i]; if (roll < at) return prizes[i]; }
  return prizes[prizes.length - 1];
}

/**
 * The slices as drawn. A common prize is cut into several slices spread around the wheel so it looks full, and its
 * slices always add up to exactly its real chance. Returns [{ prize, size }] where size is a share of the wheel.
 */
export function wheelSlices(prizes) {
  const out = [];
  chances(prizes).forEach((c, prize) => {
    const parts = Math.max(1, Math.round(c / 0.1));
    for (let k = 0; k < parts; k++) out.push({ prize, size: c / parts, at: (k + 0.5) / parts });
  });
  out.sort((x, y) => x.at - y.at || x.prize - y.prize);
  // Two slices of the same prize side by side would look like one fat slice: swap until none are (when it's possible).
  const n = out.length, clash = () => out.reduce((sum, s, i) => sum + (n > 1 && s.prize === out[(i + 1) % n].prize ? 1 : 0), 0);
  for (let round = 0, now = clash(); now && round < 20; round++) {
    const before = now;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      [out[i], out[j]] = [out[j], out[i]];
      const then = clash();
      if (then < now) now = then; else [out[i], out[j]] = [out[j], out[i]];
    }
    if (now === before) break;
  }
  return out.map(({ prize, size }) => ({ prize, size }));
}

/** "10% off", "$5 store credit"... `T` gives the shopper's language, `lang` and `currency` their numbers. Also runs in the browser. */
export function prizeLabel(p, T, lang, currency) {
  const n = (opts) => { try { return new Intl.NumberFormat(lang, opts).format(p.value); } catch { return new Intl.NumberFormat("en-US", opts).format(p.value); } };
  const money = () => n({ style: "currency", currency: currency || "USD", currencyDisplay: "narrowSymbol", ...(p.value % 1 ? {} : { minimumFractionDigits: 0, maximumFractionDigits: 0 }) });
  if (p.type === "percent") return T("{x}% off", { x: n({ maximumFractionDigits: 2 }) });
  if (p.type === "amount") return T("{x} off", { x: money() });
  if (p.type === "credit") return T("{x} store credit", { x: money() });
  if (p.type === "points") return T("{x} points", { x: n({}) });
  if (p.type === "shipping") return T("Free shipping");
  if (p.type === "again") return T("Spin again");
  return p.text;
}

/** The line under the prize, in plain words. Dates are formatted by whoever shows it. */
export function prizeNote(info, T, day) {
  if (!info.delivered && info.type !== "gift") return T("The store is adding it by hand. You'll have it soon.");
  if (info.code) return info.until ? T("Type this code in at checkout on your next order. It works once, and it's good through {x}.", { x: day(info.until) }) : T("Type this code in at checkout on your next order. It works once.");
  if (info.type === "credit") return T("It's on your account now. Sign in with the same email at checkout to use it.");
  if (info.type === "points") return T("They're on your account now.");
  if (info.type === "gift") return info.shipped ? T("Your order already shipped, so the store will be in touch about your gift.") : T("The store will pack it with your order.");
  return "";
}

/** Which permissions these prizes need from Shopify. Seeing paid orders is always one of them. */
export function scopesFor(prizes) {
  const need = new Set(["read_orders"]);
  for (const p of prizes) {
    if (isCode(p.type)) need.add("write_discounts");
    if (p.type === "credit") need.add("write_store_credit_account_transactions");
    if (p.type === "gift") need.add("write_orders");
  }
  return [...need];
}
