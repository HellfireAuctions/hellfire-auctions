// Live carts: the plain rules (no database, no Shopify). A "book" is a Map: cart token -> cart.
// A cart keeps only what the owner needs to see: the items, the total, when it last changed and, when Shopify knows it,
// who it belongs to. Emptied carts are dropped, not counted as anything.

export const NOW_MS = 30 * 60_000; // changed in the last 30 minutes = shopping now
export const CHECKOUT_MS = 2 * 3600_000;
export const KEEP_MS = 14 * 86_400_000;
export const MAX_CARTS = 1500;

export const cartToken = (v) => {
  const t = String(v || "").split("?")[0].trim(); // the store's cookie adds ?key=..., Shopify's notices don't
  return /^[\w-]{8,100}$/.test(t) ? t : null;
};
const text = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const cents = (v) => Math.round((Number(v) || 0) * 100);
const time = (v, now) => { const t = Date.parse(v || ""); return Number.isFinite(t) ? Math.min(t, now) : now; };

function readItems(list) {
  return (Array.isArray(list) ? list : []).filter((l) => Number(l?.quantity) > 0).slice(0, 60).map((l) => ({
    p: l.product_id ? String(l.product_id) : null,
    n: text(l.product_title || l.title, 120) || "Item",
    v: /^default title$/i.test(l.variant_title || "") ? "" : text(l.variant_title, 60),
    q: Math.min(999, Math.round(Number(l.quantity))),
    c: l.line_price != null ? cents(l.line_price) : cents(l.price) * Math.round(Number(l.quantity)),
  }));
}
const sum = (items) => items.reduce((s, i) => s + i.c, 0);

function person(c, email) {
  const who = {};
  const id = String(c?.id || "").replace(/\D/g, "");
  if (id) who.id = id;
  const name = text([c?.first_name, c?.last_name].filter(Boolean).join(" ") || [c?.default_address?.first_name, c?.default_address?.last_name].filter(Boolean).join(" "), 80);
  if (name) who.name = name;
  const mail = text(email || c?.email, 120);
  if (mail.includes("@")) who.email = mail;
  return who;
}
const known = (who) => who && Object.keys(who).length > 0;

export function onCart(book, payload, now = Date.now()) {
  const t = cartToken(payload?.token || payload?.id);
  if (!t) return false;
  const items = readItems(payload.line_items);
  const at = time(payload.updated_at, now);
  const old = book.get(t);
  if (old && old.at > at) return false; // Shopify can deliver notices out of order
  if (old?.bought && (!items.length || at - old.bought.at < 60_000)) return false; // the cart is emptied when they buy
  if (!items.length) return book.delete(t);
  book.set(t, { made: old?.bought ? at : old?.made || time(payload.created_at, at), at, items, total: sum(items), ...(known(old?.who) ? { who: old.who } : {}), ...(old?.checkout && !old.bought ? { checkout: old.checkout } : {}) });
  return true;
}

export function onCheckout(book, payload, now = Date.now()) {
  const t = cartToken(payload?.cart_token);
  if (!t) return false;
  const old = book.get(t);
  if (old?.bought) return false;
  const items = readItems(payload.line_items);
  if (!old && !items.length) return false;
  const at = time(payload.updated_at, now);
  const who = person({ first_name: payload.shipping_address?.first_name || payload.billing_address?.first_name, last_name: payload.shipping_address?.last_name || payload.billing_address?.last_name, ...(payload.customer || {}) }, payload.email);
  book.set(t, { made: old?.made || at, at: Math.max(old?.at || 0, at), items: items.length ? items : old.items, total: items.length ? sum(items) : old.total, who: { ...old?.who, ...who }, checkout: at });
  return true;
}

export function onOrder(book, payload, now = Date.now()) {
  if (payload?.test) return false;
  let t = cartToken(payload?.cart_token);
  const who = person(payload.customer, payload.email);
  if (!t || !book.has(t)) {
    // no cart on the order: the same signed-in shopper's newest open cart, if they have one
    const mine = who.id ? [...book].filter(([, c]) => c.who?.id === who.id && !c.bought).sort((a, b) => b[1].at - a[1].at)[0] : null;
    if (mine) t = mine[0];
  }
  if (!t) return false; // made by hand or by another sales channel: never a shopper's cart
  const old = book.get(t);
  const items = readItems(payload.line_items);
  const at = time(payload.created_at, now);
  book.set(t, { made: old?.made || at, at, items: items.length ? items : old?.items || [], total: payload.total_price != null ? cents(payload.total_price) : sum(items), who: { ...old?.who, ...who }, bought: { at, order: text(payload.name, 30), id: String(payload.id || "").replace(/\D/g, "") } });
  return true;
}

// A signed-in shopper's page said "this cart is mine". Their id comes signed from Shopify, never from the page.
export function onHello(book, token, customerId, waiting) {
  const t = cartToken(token), id = String(customerId || "").replace(/\D/g, "");
  if (!t || !id) return false;
  const c = book.get(t);
  if (!c) { waiting.set(t, id); if (waiting.size > 2000) waiting.delete(waiting.keys().next().value); return false; }
  if (c.who?.id === id) return false;
  c.who = { id };
  return true;
}
export function claimWaiting(book, waiting) {
  let changed = false;
  for (const [t, id] of waiting) if (book.has(t)) { waiting.delete(t); const c = book.get(t); if (c.who?.id !== id) { c.who = { ...(c.who?.id ? {} : c.who), id }; changed = true; } }
  return changed;
}

export function prune(book, now = Date.now()) {
  for (const [t, c] of book) if (now - c.at > KEEP_MS) book.delete(t);
  if (book.size > MAX_CARTS) for (const [t] of [...book].sort((a, b) => a[1].at - b[1].at).slice(0, book.size - MAX_CARTS)) book.delete(t);
}
export const toRows = (book) => Object.fromEntries(book);
export function fromRows(rows) {
  const book = new Map();
  for (const [t, c] of Object.entries(rows || {})) if (cartToken(t) && c && Array.isArray(c.items) && Number.isFinite(c.at)) book.set(t, c);
  return book;
}
// Two servers can overlap for a minute during an update: the newer version of each cart wins.
export function mergeInto(book, saved, dropped = new Set()) {
  for (const [t, c] of saved) {
    const mine = book.get(t);
    if (!mine ? !dropped.has(t) : c.at > mine.at) book.set(t, c);
  }
}

export function forgetPerson(book, customerId) {
  const id = String(customerId || "").replace(/\D/g, "");
  let changed = false;
  for (const c of book.values()) if (id && c.who?.id === id) { delete c.who; changed = true; }
  return changed;
}

export function statusOf(c, now = Date.now()) {
  if (c.bought) return "BOUGHT";
  if (c.checkout && now - c.checkout < CHECKOUT_MS) return "CHECKOUT";
  return now - c.at < NOW_MS ? "NOW" : "WAITING";
}

export function cartsView(book, { now = Date.now(), dayStart = now - 86_400_000, photos = new Map() } = {}) {
  const rows = [...book].map(([t, c]) => ({
    key: t, status: statusOf(c, now), at: c.at, total: c.total, name: c.who?.name || "", email: c.who?.email || "", customer: c.who?.id || "", order: c.bought?.order || "", orderId: c.bought?.id || "",
    items: c.items.map((i) => ({ name: i.n, variant: i.v, quantity: i.q, total: i.c, product: i.p, photo: photos.get(i.p) || "" })),
  })).sort((a, b) => b.at - a.at);
  const count = (s) => rows.filter((r) => r.status === s).length;
  return { rows: rows.slice(0, 300), counts: { now: count("NOW"), checkout: count("CHECKOUT"), bought: rows.filter((r) => r.status === "BOUGHT" && r.at >= dayStart).length } };
}
