// Simple giveaways: the database side, and the clock that plays each one on time.
// The winner is drawn here, on the server, once, before anything moves on a screen, so it can't be changed by a browser.
import crypto from "node:crypto";
import prisma from "./db.server.js";
import { cached, onDataChanged } from "./live-cache.server.js";
import { readShopPlan } from "./plans.server.js";
import { mediaFor } from "./calendar-media.server.js";
import { COUNTDOWN_MS, MAX_NAMES, drawCalendarItems, drawState, entrantsOf, publicName, readGiveaway, readQuick, shuffle, timing, winnerKeys } from "./draws-core.js";

// Being built: only these stores see it. GIVEAWAY_SHOPS (comma-separated, or "all") replaces the list.
const BETA = "hellfire-auctions-dev.myshopify.com";
export function drawsAllowed(shop) {
  const list = String(process.env.GIVEAWAY_SHOPS || BETA).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes("all") || list.includes(String(shop || "").toLowerCase());
}
export const drawsPaid = async (shop) => Boolean((await readShopPlan(shop)).giveaways);
const LOCKED = "Giveaways come with the Inferno plan.";
const MAX_OPEN = 20;

const byTime = [{ createdAt: "asc" }, { id: "asc" }];
const entriesOf = (giveawayId) => prisma.giveawayEntry.findMany({ where: { giveawayId }, orderBy: byTime, select: { id: true, name: true, customerId: true } });

// ---------- the store owner ----------
export async function listDraws(shop) {
  const rows = await prisma.giveaway.findMany({ where: { shop }, orderBy: { createdAt: "desc" }, take: 60, include: { _count: { select: { entries: true } } } });
  const drawn = rows.filter((g) => g.drawnAt).map((g) => g.id);
  const entries = drawn.length ? await prisma.giveawayEntry.findMany({ where: { giveawayId: { in: drawn }, id: { in: rows.flatMap((g) => winnerKeys(g.result, g.winners)) } }, select: { id: true, name: true, customerId: true } }) : [];
  const who = new Map(entries.map((e) => [e.id, e]));
  return rows.map((g) => {
    const names = Array.isArray(g.names) ? g.names : [];
    return {
      id: g.id, game: g.game, prize: g.prize, title: g.title || "", details: g.details || "", quick: g.quick, winners: g.winners, seconds: g.seconds, mediaId: g.mediaId || "", names,
      closesAt: g.closesAt?.getTime() || null, playsAt: g.playsAt?.getTime() || null, drawnAt: g.drawnAt?.getTime() || null,
      over: g.drawnAt ? g.startsAt.getTime() + timing(g.game, g.seconds, Math.min(g.winners, g.result?.order?.length || 0)).total : null,
      entered: g._count.entries, total: g._count.entries + names.length, left: g.drawnAt ? (g.result?.order?.length || 0) - (g.result?.passed?.length || 0) - g.winners : 0,
      won: winnerKeys(g.result, g.winners).map((k) => (k[0] === "n" && /^n\d+$/.test(k) ? { key: k, name: names[Number(k.slice(1))] || "?" } : { key: k, name: who.get(k)?.name || "?", customerId: who.get(k)?.customerId || null })),
    };
  });
}

export async function saveDraw(shop, id, input, tz) {
  if (!(await drawsPaid(shop))) return { error: LOCKED };
  const { giveaway, error } = readGiveaway(input, tz);
  if (error) return { error };
  if (id) {
    const old = await prisma.giveaway.findFirst({ where: { id, shop }, include: { _count: { select: { entries: true } } } });
    if (!old) return { error: "That giveaway was already deleted." };
    if (old.drawnAt) return { error: "That game already played, so it can't be changed." };
    if (old._count.entries + giveaway.names.length > MAX_NAMES) return { error: `A giveaway holds up to ${MAX_NAMES.toLocaleString("en-US")} names.` };
    const { count } = await prisma.giveaway.updateMany({ where: { id, shop, drawnAt: null }, data: giveaway });
    return count ? { id } : { error: "That game already played, so it can't be changed." };
  }
  if ((await prisma.giveaway.count({ where: { shop, drawnAt: null, quick: false } })) >= MAX_OPEN) return { error: `You can have ${MAX_OPEN} giveaways waiting at once.` };
  return { id: (await prisma.giveaway.create({ data: { ...giveaway, shop } })).id };
}

/** A pasted list, drawn right now. */
export async function quickDraw(shop, input) {
  if (!(await drawsPaid(shop))) return { error: LOCKED };
  const { giveaway, error } = readQuick(input);
  if (error) return { error };
  const g = await prisma.giveaway.create({ data: { ...giveaway, shop, quick: true } });
  const drawn = await draw(g.id, { countdown: 4000, notified: true });
  return drawn ? { state: drawState(drawn, entrantsOf(drawn)) } : { error: "The draw didn't go through. Please try again." };
}

/** "Play it now": entries close this second and the game begins. */
export async function playNow(shop, id) {
  const now = new Date();
  const { count } = await prisma.giveaway.updateMany({ where: { id, shop, drawnAt: null, quick: false }, data: { closesAt: now, playsAt: now } });
  if (!count) return { error: "That game already played." };
  const drawn = await draw(id);
  return drawn?.result?.order?.length ? { ok: true } : { error: "Nobody was in it, so there was nothing to draw." };
}

/** A winner can't be reached: the prize goes to whoever came home next. */
export async function passOn(shop, id, key) {
  const g = await prisma.giveaway.findFirst({ where: { id, shop, drawnAt: { not: null } } });
  if (!g || !winnerKeys(g.result, g.winners).includes(key)) return { error: "That winner was already changed." };
  if (g.result.order.length - (g.result.passed || []).length <= g.winners) return { error: "There's nobody left in line." };
  const result = { ...g.result, passed: [...(g.result.passed || []), key] };
  const next = winnerKeys(result, g.winners).find((k) => !winnerKeys(g.result, g.winners).includes(k));
  // Only if nobody changed it in the meantime (two tabs).
  const { count } = await prisma.giveaway.updateMany({ where: { id, updatedAt: g.updatedAt }, data: { result } });
  if (!count) return { error: "That winner was already changed." };
  const e = await prisma.giveawayEntry.findUnique({ where: { id: next } }).catch(() => null);
  if (e?.customerId) tell("notifyDrawWinner", { shop, giveaway: g, customerId: e.customerId });
  return { ok: true };
}
export const deleteDraw = (shop, id) => prisma.giveaway.deleteMany({ where: { id, shop } });
export const entrantNames = async (shop, id) => {
  const g = await prisma.giveaway.findFirst({ where: { id, shop } });
  return g ? entrantsOf(g, await entriesOf(id)).map((e) => ({ key: e.key, name: e.name, customerId: e.customerId || null })) : [];
};
export const removeEntry = async (shop, id, key) => prisma.giveawayEntry.deleteMany({ where: { id: key, shop, giveawayId: id, giveaway: { drawnAt: null } } });

// ---------- shoppers ----------
// Kept in memory until something changes, so a page full of people waiting never wakes the database.
const board = (shop) => cached("draws:" + shop, async () => prisma.giveaway.findMany({
  where: { shop, quick: false, OR: [{ drawnAt: null }, { drawnAt: { gt: new Date(Date.now() - 60 * 864e5) } }] }, orderBy: { playsAt: "asc" }, take: 60,
}), { maxAgeMs: 30 * 60_000 });
const crowd = (g) => cached("draw:" + g.id, async () => entrantsOf(g, await entriesOf(g.id)));

/** The one asked for; otherwise the next one coming up; otherwise the last one played. */
export async function shopDraw(shop, id, customerId, now = Date.now()) {
  const all = await board(shop);
  const live = (g) => g.drawnAt && now < g.startsAt.getTime() + timing(g.game, g.seconds, g.winners).total + 10 * 60_000;
  let g = id ? all.find((x) => x.id === id) : all.find(live) || all.find((x) => !x.drawnAt) || [...all].reverse().find((x) => x.drawnAt);
  if (!g) return null;
  if (!g.drawnAt && g.playsAt.getTime() <= now) g = (await draw(g.id)) || g; // the clock normally got here first
  const [entrants, media] = await Promise.all([crowd(g), g.mediaId ? mediaFor(shop, [g.mediaId]).catch(() => new Map()) : new Map()]);
  const m = media.get(g.mediaId);
  return {
    ...drawState(g, entrants, { customerId, now: Date.now() }), picture: m?.media || "",
    others: all.filter((x) => !x.drawnAt && x.id !== g.id && x.closesAt.getTime() > now).slice(0, 5).map((x) => ({ id: x.id, prize: x.prize, closesAt: x.closesAt.getTime() })),
  };
}

async function shopperName(shop, customerId) {
  const { unauthenticated } = await import("./shopify.server.js");
  const { admin } = await unauthenticated.admin(shop);
  const json = await (await admin.graphql(`#graphql
    query GiveawayShopper($id: ID!) { customer(id: $id) { firstName lastName } }`, { variables: { id: `gid://shopify/Customer/${customerId}` } })).json();
  return publicName({ ...(json?.data?.customer || {}), id: customerId });
}

export async function enterDraw(shop, id, customerId) {
  if (!/^\d{1,20}$/.test(String(customerId || ""))) return { error: "signin" };
  const g = await prisma.giveaway.findFirst({ where: { id, shop, quick: false }, include: { _count: { select: { entries: true } } } });
  if (!g) return { error: "gone" };
  if (g.drawnAt || Date.now() >= g.closesAt.getTime()) return { error: "closed" };
  if (await prisma.blockedBidder.findUnique({ where: { shop_customerId: { shop, customerId: String(customerId) } } })) return { error: "blocked" };
  if (g._count.entries + (Array.isArray(g.names) ? g.names.length : 0) >= MAX_NAMES) return { error: "full" };
  let name;
  try { name = await shopperName(shop, customerId); } catch { name = publicName({ id: customerId }); }
  if (Date.now() >= g.closesAt.getTime()) return { error: "closed" };
  try {
    await prisma.giveawayEntry.create({ data: { giveawayId: id, shop, customerId: String(customerId), name } });
  } catch (e) {
    if (e?.code === "P2002") return { ok: true }; // already in: one entry for each person
    if (e?.code === "P2003") return { error: "gone" };
    throw e;
  }
  return { ok: true };
}
export async function leaveDraw(shop, id, customerId) {
  await prisma.giveawayEntry.deleteMany({ where: { giveawayId: id, shop, customerId: String(customerId), giveaway: { drawnAt: null, closesAt: { gt: new Date() } } } });
  return { ok: true };
}

/** For the store calendar. */
export async function drawsForCalendar(shop, tz) {
  if (!drawsAllowed(shop)) return [];
  try {
    const rows = await cached("draws-calendar:" + shop, async () => {
      const list = await board(shop);
      const done = list.filter((g) => g.drawnAt);
      const won = done.length ? await prisma.giveawayEntry.findMany({ where: { id: { in: done.flatMap((g) => winnerKeys(g.result, g.winners)) } }, select: { id: true, name: true } }) : [];
      const who = new Map(won.map((e) => [e.id, e.name]));
      return list.map((g) => ({ ...g, over: g.drawnAt ? g.startsAt.getTime() + timing(g.game, g.seconds, g.winners).total : 0, won: winnerKeys(g.result, g.winners).map((k) => who.get(k) || (Array.isArray(g.names) ? g.names[Number(k.slice(1))] : "") || "").filter(Boolean) }));
    });
    const now = Date.now();
    // Nobody reads the winner on the calendar while the game is still playing.
    return drawCalendarItems(rows.map((g) => (g.drawnAt && now < g.over ? { ...g, won: [] } : g)), tz, await mediaFor(shop, rows.map((g) => g.mediaId)));
  } catch (error) {
    console.error("[giveaways] calendar skipped:", error?.message || error);
    return [];
  }
}

// ---------- the draw ----------
const drawing = new Map(); // one at a time for each giveaway
export function draw(id, opts) {
  if (!drawing.has(id)) drawing.set(id, drawOnce(id, opts).finally(() => drawing.delete(id)));
  return drawing.get(id);
}
async function drawOnce(id, { countdown = COUNTDOWN_MS, notified = false } = {}) {
  const g = await prisma.giveaway.findUnique({ where: { id } });
  if (!g || g.drawnAt) return g;
  const keys = entrantsOf(g, await entriesOf(id)).map((e) => e.key);
  const now = Date.now();
  const result = { order: shuffle(keys, (n) => crypto.randomInt(n)), passed: [], seed: crypto.randomInt(1, 2 ** 31) };
  // Only counts if it is still waiting to be drawn: a second try at the same moment changes nothing.
  await prisma.giveaway.updateMany({ where: { id, drawnAt: null }, data: { result, drawnAt: new Date(now), startsAt: new Date(now + countdown), ...(notified || !keys.length ? { notifiedAt: new Date(now) } : {}) } });
  const saved = await prisma.giveaway.findUnique({ where: { id } });
  console.log("[giveaways] drawn", JSON.stringify({ shop: g.shop, id, game: g.game, names: keys.length, winners: Math.min(g.winners, keys.length) }));
  return saved;
}

function tell(fn, args) {
  import("./notifications.server.js").then((m) => m[fn](args)).catch((e) => console.error(`[giveaways] ${fn}`, e?.message || e));
}
async function announce(g) { // after the game has finished on everybody's screen
  const { count } = await prisma.giveaway.updateMany({ where: { id: g.id, notifiedAt: null }, data: { notifiedAt: new Date() } });
  if (count !== 1) return;
  const everyone = new Map(entrantsOf(g, await entriesOf(g.id)).map((e) => [e.key, e]));
  const winners = winnerKeys(g.result, g.winners).map((k) => everyone.get(k)).filter(Boolean);
  for (const w of winners) if (w.customerId) tell("notifyDrawWinner", { shop: g.shop, giveaway: g, customerId: w.customerId });
  tell("notifyDrawOwner", { shop: g.shop, giveaway: g, winners: winners.map((w) => ({ name: w.name, customerId: w.customerId || null })), total: g.result.order.length });
}

// ---------- the clock ----------
// Sleeps until the next giveaway is due. It asks the database only when the app starts and when a giveaway changes.
let timer = null, due = null, soon = null;
const overAt = (g) => g.startsAt.getTime() + timing(g.game, g.seconds, Math.min(g.winners, g.result?.order?.length || 1)).total;
export async function drawsTick(now = Date.now()) {
  const open = await prisma.giveaway.findMany({ where: { OR: [{ drawnAt: null, quick: false }, { drawnAt: { not: null }, notifiedAt: null }] }, orderBy: { playsAt: "asc" }, take: 500 });
  let next = Infinity;
  for (const g of open) {
    try {
      const at = g.drawnAt ? overAt(g) : g.playsAt.getTime();
      if (at > now) { next = Math.min(next, at); continue; }
      if (g.drawnAt) await announce(g);
      else { const d = await draw(g.id); if (d?.drawnAt && !d.notifiedAt) next = Math.min(next, overAt(d)); }
    } catch (error) {
      console.error("[giveaways] could not play", g.id, error?.message || error);
      next = Math.min(next, now + 60_000);
    }
  }
  return next;
}
function sleep() {
  clearTimeout(timer);
  if (due === Infinity || due == null) return;
  timer = setTimeout(() => (Date.now() >= due ? wake() : sleep()), Math.min(Math.max(50, due - Date.now()), 6 * 3600_000)); // long waits are taken in steps
  timer.unref?.();
}
async function wake() {
  try { due = await drawsTick(); } catch (error) { console.error("[giveaways] clock:", error?.message || error); due = Date.now() + 5 * 60_000; }
  sleep();
}
export function startDraws() {
  if (globalThis.__HELLFIRE_DRAWS__) return;
  globalThis.__HELLFIRE_DRAWS__ = true;
  onDataChanged((model) => {
    if (model !== "Giveaway" || soon) return;
    soon = setTimeout(() => { soon = null; wake(); }, 1000);
    soon.unref?.();
  });
  setTimeout(wake, 5000).unref?.();
}

// ---------- privacy ----------
/** Shopify asked us to forget a shopper: they leave waiting giveaways, and played ones keep only a blank name. */
export async function forgetDrawCustomer(shop, customerId) {
  const mine = { shop, customerId: String(customerId) };
  await prisma.giveawayEntry.deleteMany({ where: { ...mine, giveaway: { drawnAt: null } } });
  const old = await prisma.giveawayEntry.findMany({ where: mine, select: { id: true } });
  for (const { id } of old) await prisma.giveawayEntry.update({ where: { id }, data: { customerId: "erased-" + id, name: "—" } });
}
export const drawDataFor = (shop, customerId) => prisma.giveawayEntry.findMany({ where: { shop, customerId: String(customerId) }, select: { name: true, createdAt: true, giveaway: { select: { prize: true } } }, take: 200 });
export async function forgetDraws(shop) {
  await prisma.giveaway.deleteMany({ where: { shop } }); // entries go with it
}
/** Played giveaways are deleted a year later, with everybody in them. */
export const eraseOldDraws = (now = Date.now()) => prisma.giveaway.deleteMany({ where: { drawnAt: { lt: new Date(now - 365 * 864e5) } } });
