// Store calendar: the database side. Off for every store until its owner turns it on.
import crypto from "node:crypto";
import prisma from "./db.server.js";
import { cached } from "./live-cache.server.js";
import { productsFor } from "./launch.server.js";
import { giveawaysFor } from "./giveaways.server.js";
import { MAX_EVENTS, calendarView, readEvent, validZone } from "./calendar-core.js";

// While it is in beta only these stores see it. CALENDAR_SHOPS (comma-separated, or "all") replaces the list.
const BETA = "onlyultrafrags.myshopify.com,777518-34.myshopify.com,hellfire-auctions-dev.myshopify.com";
export function calendarAllowed(shop) {
  const list = String(process.env.CALENDAR_SHOPS || BETA).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes("all") || list.includes(String(shop || "").toLowerCase());
}

export const CALENDAR_DEFAULTS = { enabled: false, heading: "Calendar", intro: "", showAuctions: true, timezone: "America/New_York" };

export async function getCalendar(shop) {
  const [row, events] = await Promise.all([
    prisma.calendarSettings.findUnique({ where: { shop } }),
    prisma.calendarEvent.findMany({ where: { shop }, orderBy: [{ startDay: "asc" }, { startTime: "asc" }], take: MAX_EVENTS }),
  ]);
  return { settings: { ...CALENDAR_DEFAULTS, ...(row || {}) }, events };
}

export async function saveCalendarSettings(shop, changes) {
  const data = {};
  if ("enabled" in changes) data.enabled = Boolean(changes.enabled);
  if ("heading" in changes) data.heading = String(changes.heading || "").trim().slice(0, 80) || CALENDAR_DEFAULTS.heading;
  if ("intro" in changes) data.intro = String(changes.intro || "").trim().slice(0, 600);
  if ("showAuctions" in changes) data.showAuctions = Boolean(changes.showAuctions);
  if ("timezone" in changes) data.timezone = validZone(changes.timezone);
  await prisma.calendarSettings.upsert({ where: { shop }, create: { ...CALENDAR_DEFAULTS, ...data, shop }, update: data });
}

export async function saveCalendarEvent(shop, id, input) {
  const { event, error } = readEvent(input);
  if (error) return { error };
  if (id) {
    const { count } = await prisma.calendarEvent.updateMany({ where: { id, shop }, data: event });
    return count ? { event } : { error: "That event was already deleted." };
  }
  if ((await prisma.calendarEvent.count({ where: { shop } })) >= MAX_EVENTS) return { error: `The calendar holds up to ${MAX_EVENTS} events. Delete some old ones first.` };
  await prisma.calendarEvent.create({ data: { ...event, shop } });
  return { event };
}

export const showCalendarEvent = (shop, id, show) => prisma.calendarEvent.updateMany({ where: { id, shop }, data: { hidden: !show } });

export const deleteCalendarEvent = (shop, id) => prisma.calendarEvent.deleteMany({ where: { id, shop } });

export async function forgetCalendar(shop) {
  await prisma.calendarEvent.deleteMany({ where: { shop } });
  await prisma.calendarSettings.deleteMany({ where: { shop } });
}

// Lets the owner look at the page before it is on. Nobody can guess it.
export const previewKey = (shop) => crypto.createHmac("sha256", process.env.SHOPIFY_API_SECRET || "dev").update("calendar:" + shop).digest("hex").slice(0, 24);
export function previewOk(shop, key) {
  const a = Buffer.from(String(key || "")), b = Buffer.from(previewKey(shop));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// The shoppers' page. Rows stay in memory until something changes, so browsing never wakes the database.
// With `all` (the owner's private preview) hidden events are drawn too.
export async function calendarPageData(shop, now = new Date(), all = false) {
  const { settings, events: saved } = await cached("calendar:" + shop, () => getCalendar(shop));
  const events = all ? saved.map((e) => ({ ...e, hidden: false })) : saved;
  const auctions = settings.showAuctions
    ? await cached("calendar-auctions:" + shop, () => prisma.auction.findMany({
        where: { shop, isTest: false, endsAt: { gt: new Date() }, status: { notIn: ["CANCELLED", "DRAFT"] } }, select: { endsAt: true }, take: 2000,
      }))
    : [];
  const [extra, products] = await Promise.all([
    giveawaysFor(shop, settings.timezone, now.getTime()),
    productsFor(shop, events.filter((e) => !e.hidden).map((e) => e.productId)),
  ]);
  return { settings, view: calendarView({ events, auctions, extra, products, tz: settings.timezone, now }) };
}
