// Store calendar: the database side. Off for every store until its owner turns it on.
import crypto from "node:crypto";
import prisma from "./db.server.js";
import { cached } from "./live-cache.server.js";
import { mediaFor } from "./calendar-media.server.js";
import { giveawaysFor } from "./giveaways.server.js";
import { drawsForCalendar } from "./draws.server.js";
import { readShopPlan } from "./plans.server.js";
import { CALENDAR_LEVELS, MAX_EVENTS, calendarView, eventsForPlan, keepLocked, planError, readEvent, validZone } from "./calendar-core.js";

// While it is in beta only these stores see it. CALENDAR_SHOPS (comma-separated, or "all") replaces the list.
const BETA = "onlyultrafrags.myshopify.com,777518-34.myshopify.com,hellfire-auctions-dev.myshopify.com";
export function calendarAllowed(shop) {
  const list = String(process.env.CALENDAR_SHOPS || BETA).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes("all") || list.includes(String(shop || "").toLowerCase());
}

/** What this store's plan lets the calendar do. */
export const calendarRules = async (shop) => CALENDAR_LEVELS[(await readShopPlan(shop)).calendar] || CALENDAR_LEVELS.SIMPLE;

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
  const rules = await calendarRules(shop);
  const old = id ? await prisma.calendarEvent.findFirst({ where: { id, shop } }) : null;
  if (id && !old) return { error: "That event was already deleted." };
  const { event, error } = readEvent(keepLocked(input, old, rules));
  if (error) return { error };
  const others = rules.perMonth ? await prisma.calendarEvent.findMany({ where: { shop, startDay: { startsWith: event.startDay.slice(0, 7) }, ...(id ? { NOT: { id } } : {}) }, select: { startDay: true } }) : [];
  const no = planError(event, old, others, rules);
  if (no) return { error: no };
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
  const { settings, events: saved, rules } = await cached("calendar:" + shop, async () => {
    const [calendar, level] = await Promise.all([getCalendar(shop), calendarRules(shop)]);
    return { ...calendar, rules: level };
  });
  const events = eventsForPlan(all ? saved.map((e) => ({ ...e, hidden: false })) : saved, rules);
  const auctions = settings.showAuctions && rules.extras
    ? await cached("calendar-auctions:" + shop, () => prisma.auction.findMany({
        where: { shop, isTest: false, endsAt: { gt: new Date() }, status: { notIn: ["CANCELLED", "DRAFT"] } }, select: { endsAt: true }, take: 2000,
      }))
    : [];
  const [games, draws, media] = await Promise.all([
    giveawaysFor(shop, settings.timezone, now.getTime()),
    drawsForCalendar(shop, settings.timezone),
    mediaFor(shop, events.filter((e) => !e.hidden).map((e) => e.mediaId)),
  ]);
  return { settings, view: calendarView({ events, auctions, extra: [...games, ...draws], media, tz: settings.timezone, now }) };
}
