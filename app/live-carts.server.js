// Live carts: kept in this server's memory, so shoppers adding and removing things all day never wake the database.
// The book is saved whenever the database is awake for something else, and otherwise at most every 2 hours, and when the server stops.
import crypto from "node:crypto";
import prisma from "./db.server.js";
import { onDataChanged } from "./live-cache.server.js";
import { readShopPlan } from "./plans.server.js";
import { claimWaiting, forgetPerson, fromRows, mergeInto, onCart, onCheckout, onHello, onOrder, prune, toRows } from "./live-carts-core.js";

// While it is in beta only these stores see it. CARTS_SHOPS (comma-separated, or "all") replaces the list.
const BETA = "onlyultrafrags.myshopify.com,777518-34.myshopify.com,hellfire-auctions-dev.myshopify.com";
export function cartsAllowed(shop) {
  const list = String(process.env.CARTS_SHOPS || BETA).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes("all") || list.includes(String(shop || "").toLowerCase());
}
export const CART_SCOPES = ["read_orders"];
export const CART_TOPICS = ["CARTS_CREATE", "CARTS_UPDATE", "CHECKOUTS_CREATE", "CHECKOUTS_UPDATE", "ORDERS_CREATE"];

const shops = new Map(); // shop -> { enabled, paid (its plan has Live Carts), book, waiting, dropped, dirty, timer }

async function load(shop) {
  const [row, plan] = await Promise.all([prisma.liveCartBook.findUnique({ where: { shop } }), readShopPlan(shop)]);
  return { enabled: Boolean(row?.enabled), paid: Boolean(plan.carts), book: fromRows(row?.carts), waiting: new Map(), dropped: new Set(), dirty: false, timer: null };
}
export function shopBook(shop) {
  let entry = shops.get(shop);
  if (!entry) {
    entry = load(shop);
    shops.set(shop, entry);
    entry.catch(() => { if (shops.get(shop) === entry) shops.delete(shop); });
  }
  return entry;
}

/** The store moved to another plan: Live Carts stops or starts again by itself (nothing is deleted early). */
export async function cartsPlanChanged(shop) {
  if (!shops.has(shop)) return;
  const [s, plan] = await Promise.all([shopBook(shop), readShopPlan(shop)]);
  s.paid = Boolean(plan.carts);
}

export async function saveBook(shop) {
  const s = await shopBook(shop);
  if (s.saving || !s.dirty) return;
  s.saving = true;
  s.dirty = false;
  clearTimeout(s.timer);
  s.timer = null;
  try {
    const row = await prisma.liveCartBook.findUnique({ where: { shop }, select: { carts: true, enabled: true } });
    if (!row) return; // the store was erased meanwhile
    mergeInto(s.book, fromRows(row.carts), s.dropped);
    s.dropped.clear();
    prune(s.book);
    await prisma.liveCartBook.updateMany({ where: { shop }, data: { carts: toRows(s.book) } });
  } catch (error) {
    s.dirty = true;
    console.error("[carts] save failed:", error?.message || error);
  } finally {
    s.saving = false;
    if (s.dirty) later(shop, s);
  }
}
function later(shop, s) {
  s.dirty = true;
  if (s.timer) return;
  s.timer = setTimeout(() => { s.timer = null; saveBook(shop); }, 120 * 60_000);
  s.timer.unref?.();
}
const g = globalThis;
if (!g.__HELLFIRE_CARTS__) {
  g.__HELLFIRE_CARTS__ = true;
  // A new version is going live: keep the carts that were not saved yet. (The web server handles the actual shutdown.)
  process.once("SIGTERM", () => { for (const [shop, p] of shops) p.then((s) => s.dirty && saveBook(shop)).catch(() => {}); });
  let soon = null;
  onDataChanged(() => { // the database is awake anyway: save now instead of waking it later
    if (soon) return;
    soon = setTimeout(() => { soon = null; for (const [shop, p] of shops) p.then((s) => s.dirty && saveBook(shop)).catch(() => {}); }, 3000);
    soon.unref?.();
  });
}

export async function cartEvent(shop, topic, payload, now = Date.now()) {
  if (!cartsAllowed(shop)) return false;
  const s = await shopBook(shop);
  if (!s.enabled || !s.paid) return false;
  const before = new Set(s.book.keys());
  const run = topic.startsWith("CARTS_") ? onCart : topic.startsWith("CHECKOUTS_") ? onCheckout : topic === "ORDERS_CREATE" ? onOrder : null;
  const changed = run ? run(s.book, payload, now) : false;
  const claimed = claimWaiting(s.book, s.waiting);
  for (const t of before) if (!s.book.has(t)) s.dropped.add(t);
  if (changed || claimed) later(shop, s);
  return changed;
}

export async function cartHello(shop, cart, customerId) {
  if (!cartsAllowed(shop)) return { on: false };
  const s = await shopBook(shop);
  if (!s.enabled || !s.paid) return { on: false };
  if (onHello(s.book, cart, customerId, s.waiting)) later(shop, s);
  return { on: true };
}

export async function setCartsEnabled(shop, enabled) {
  await prisma.liveCartBook.upsert({ where: { shop }, create: { shop, enabled, carts: {} }, update: { enabled } });
  (await shopBook(shop)).enabled = enabled;
}
export async function forgetCartCustomer(shop, customerId) {
  const s = await shopBook(shop);
  if (forgetPerson(s.book, customerId)) await prisma.liveCartBook.updateMany({ where: { shop }, data: { carts: toRows(s.book) } });
}
export async function forgetCarts(shop) {
  shops.delete(shop);
  await prisma.liveCartBook.deleteMany({ where: { shop } });
}

// ---------- names and photos: looked up only while the owner is looking ----------
const photos = new Map(); // product id -> { url, at }
export async function lookUp(admin, shop) {
  const s = await shopBook(shop);
  const carts = [...s.book.values()].sort((a, b) => b.at - a.at).slice(0, 300);
  const people = [...new Set(carts.filter((c) => c.who?.id && !c.who.name && !c.who.asked).map((c) => c.who.id))].slice(0, 100);
  const products = [...new Set(carts.flatMap((c) => c.items.map((i) => i.p)))].filter((p) => p && !(Date.now() - (photos.get(p)?.at || 0) < 6 * 3600_000)).slice(0, 100);
  if (people.length || products.length) {
    try {
      const res = await admin.graphql(`#graphql
        query LiveCartDetails($people: [ID!]!, $products: [ID!]!) {
          people: nodes(ids: $people) { ... on Customer { id displayName defaultEmailAddress { emailAddress } } }
          products: nodes(ids: $products) { ... on Product { id featuredMedia { preview { image { url(transform: { maxWidth: 160, maxHeight: 160 }) } } } } }
        }`, { variables: { people: people.map((id) => `gid://shopify/Customer/${id}`), products: products.map((id) => `gid://shopify/Product/${id}`) } });
      const data = (await res.json())?.data || {};
      const names = new Map((data.people || []).filter(Boolean).map((p) => [p.id.split("/").pop(), p]));
      for (const c of carts) {
        const p = c.who && names.get(c.who.id);
        if (p && !c.who.name) { c.who.name = String(p.displayName || "").slice(0, 80); c.who.email ||= p.defaultEmailAddress?.emailAddress || ""; if (!c.who.name) c.who.asked = 1; later(shop, s); }
      }
      if (photos.size > 5000) photos.clear();
      for (const id of products) photos.set(id, { url: "", at: Date.now() });
      for (const p of data.products || []) if (p?.id) photos.set(p.id.split("/").pop(), { url: p.featuredMedia?.preview?.image?.url || "", at: Date.now() });
    } catch (error) {
      console.error("[carts] names and photos could not be read:", error?.message || error);
    }
  }
  return new Map([...photos].map(([id, p]) => [id, p.url]));
}

// ---------- Shopify's notices, only for a store that turned this on ----------
const address = () => `${String(process.env.SHOPIFY_APP_URL || "").replace(/\/$/, "")}/webhooks/carts`;
async function gql(admin, query, variables) {
  const body = await (await admin.graphql(query, { variables })).json();
  if (body.errors?.length) throw new Error(body.errors.map((e) => e.message).join("; "));
  return body.data;
}
async function ours(admin) {
  const d = await gql(admin, `#graphql
    query CartHooks($topics: [WebhookSubscriptionTopic!]) { webhookSubscriptions(first: 50, topics: $topics) { nodes { id topic uri } } }`, { topics: CART_TOPICS });
  return (d?.webhookSubscriptions?.nodes || []).filter((n) => n.uri === address());
}
export async function subscribeCarts(admin) {
  const have = new Set((await ours(admin)).map((n) => n.topic));
  const errors = [];
  for (const topic of CART_TOPICS) {
    if (have.has(topic)) continue;
    const d = await gql(admin, `#graphql
      mutation CartHook($topic: WebhookSubscriptionTopic!, $sub: WebhookSubscriptionInput!) {
        webhookSubscriptionCreate(topic: $topic, webhookSubscription: $sub) { webhookSubscription { id } userErrors { message } }
      }`, { topic, sub: { uri: address() } });
    errors.push(...(d?.webhookSubscriptionCreate?.userErrors || []).map((e) => `${topic}: ${e.message}`));
  }
  return errors;
}
export async function unsubscribeCarts(admin) {
  for (const n of await ours(admin)) await gql(admin, `#graphql
    mutation CartUnhook($id: ID!) { webhookSubscriptionDelete(id: $id) { deletedWebhookSubscriptionId } }`, { id: n.id });
}

// Checked in memory, not through Shopify's library, which would read the database for every single cart change.
export function cartNotice(headers, raw, secret = process.env.SHOPIFY_API_SECRET) {
  const given = Buffer.from(headers.get("x-shopify-hmac-sha256") || "", "base64");
  const shop = String(headers.get("x-shopify-shop-domain") || "").toLowerCase();
  const topic = String(headers.get("x-shopify-topic") || "").replaceAll("/", "_").toUpperCase();
  if (!secret || !given.length || !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop) || !topic) return { status: 400 };
  const real = crypto.createHmac("sha256", secret).update(raw).digest();
  if (real.length !== given.length || !crypto.timingSafeEqual(real, given)) return { status: 401 };
  try {
    return { status: 200, shop, topic, payload: JSON.parse(raw.toString("utf8")) };
  } catch {
    return { status: 400 };
  }
}
