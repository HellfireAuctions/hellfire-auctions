// Store calendar: the plain rules (no database, no Shopify). Days and times are kept as the store's own wall clock
// ("2027-01-15", "20:00"), so an 8 PM show stays 8 PM when the clocks change.

import { PRODUCT_ID, launchFields } from "./launch-core.js";

export const KINDS = [
  { key: "EVENT", label: "Event", color: "#c2410c" },
  { key: "SALE", label: "Sale", color: "#b91c1c" },
  { key: "LIVE", label: "Live show", color: "#7e22ce" },
  { key: "GIVEAWAY", label: "Giveaway", color: "#15803d" },
  { key: "LAUNCH", label: "New launch", color: "#be185d" },
  { key: "DEAL", label: "Deal of the day", color: "#92580a" },
  { key: "SHIPPING", label: "Shipping", color: "#1d4ed8" },
  { key: "CLOSED", label: "Closed", color: "#4b5563" },
];
export const AUCTION_KIND = { key: "AUCTION", label: "Auctions", color: "#0f766e" };
export const REPEATS = [
  { key: "NONE", label: "Does not repeat" },
  { key: "WEEKLY", label: "Every week" },
  { key: "BIWEEKLY", label: "Every 2 weeks" },
  { key: "MONTHLY", label: "Every month, same date" },
];
export const MAX_EVENTS = 500;
export const MAX_NOTES = 20000;
const DEFAULT_TZ = "America/New_York";
const pad = (n) => String(n).padStart(2, "0");

export function validDay(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +m[1] >= 2000 && +m[1] <= 2100 ? m[0] : null;
}
export const validTime = (value) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || "")) ? String(value) : null);
export function validZone(tz) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz || DEFAULT_TZ;
  } catch {
    return DEFAULT_TZ;
  }
}
const utc = (day) => Date.parse(day + "T00:00:00Z");
export const addDays = (day, n) => new Date(utc(day) + n * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86_400_000);
export function dayIn(when, tz = DEFAULT_TZ) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(when));
}

// The exact moment of a wall-clock day and time in the store's zone. Two passes: right on clock-change days too.
export function localToUtc(day, time, tz = DEFAULT_TZ) {
  const naive = Date.parse(`${day}T${time}:00Z`);
  const offset = (ms) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms;
  };
  return new Date(naive - offset(naive - offset(naive)));
}

export function clockLabel(time) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}${m ? ":" + pad(m) : ""} ${h < 12 ? "AM" : "PM"}`;
}
export function timeLabel(e) {
  if (!e.startTime) return "All day";
  return clockLabel(e.startTime) + (e.endTime ? " to " + clockLabel(e.endTime) : "");
}

// Only a web address or a page of the store itself. "hellfirefrags.com/x" is taken as https.
export function cleanLink(value) {
  let s = String(value || "").trim();
  if (!s || s.startsWith("//")) return null;
  if (/^\/(?!\/)[^\s\\]*$/.test(s)) return s.slice(0, 500);
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = "https://" + s;
  try {
    const u = new URL(s);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".") ? u.href.slice(0, 500) : null;
  } catch {
    return null;
  }
}

// What the owner typed -> { event } or { error }.
export function readEvent(input) {
  const title = String(input.title || "").replace(/\s+/g, " ").trim().slice(0, 100);
  if (!title) return { error: "Give the event a title." };
  const startDay = validDay(input.startDay);
  if (!startDay) return { error: "Choose the start date." };
  const endDay = input.endDay ? validDay(input.endDay) : startDay;
  if (!endDay) return { error: "The end date isn't a real date." };
  if (endDay < startDay) return { error: "The end date is before the start date." };
  const span = daysBetween(startDay, endDay);
  if (span > 120) return { error: "One event can last up to 120 days." };
  const allDay = input.allDay === true || input.allDay === "1" || input.allDay === "on";
  const startTime = allDay ? null : validTime(input.startTime);
  if (!allDay && !startTime) return { error: "Choose a start time, or tick All day / no time." };
  const endTime = allDay || !input.endTime ? null : validTime(input.endTime);
  if (endTime && span === 0 && endTime <= startTime) return { error: "The end time is before the start time. If it runs past midnight, set the end date to the next day." };
  const repeat = REPEATS.some((r) => r.key === input.repeat) ? input.repeat : "NONE";
  const every = { WEEKLY: 7, BIWEEKLY: 14, MONTHLY: 28 }[repeat];
  if (every && span >= every) return { error: "The event is longer than the time between repeats." };
  const repeatUntil = repeat === "NONE" || !input.repeatUntil ? null : validDay(input.repeatUntil);
  if (repeatUntil && repeatUntil < startDay) return { error: "The repeat ends before the event starts." };
  const link = cleanLink(input.link);
  if (String(input.link || "").trim() && !link) return { error: "That link doesn't look right. Copy it from the address bar and paste it in." };
  const notes = String(input.notes || "").replace(/\r\n?/g, "\n").trimEnd() || null;
  if (notes && notes.length > MAX_NOTES) return { error: "The description is too long. Split it into two events." };
  return {
    event: {
      title, kind: KINDS.some((k) => k.key === input.kind) ? input.kind : "EVENT", startDay, endDay, startTime, endTime,
      repeat, repeatUntil, link, productId: PRODUCT_ID.test(input.productId || "") ? input.productId : null, deal: String(input.deal || "").replace(/\s+/g, " ").trim().slice(0, 80) || null,
      hidden: input.hidden === true || input.hidden === "1", notes, location: String(input.location || "").replace(/\s+/g, " ").trim().slice(0, 200) || null,
    },
  };
}

// Every start day of an event that touches [from, to].
export function occurrences(e, from, to) {
  const span = daysBetween(e.startDay, e.endDay);
  const last = e.repeatUntil && e.repeatUntil < to ? e.repeatUntil : to;
  const out = [];
  const take = (day) => { if (day <= last && addDays(day, span) >= from) out.push(day); };
  if (e.repeat === "WEEKLY" || e.repeat === "BIWEEKLY") {
    const step = e.repeat === "WEEKLY" ? 7 : 14;
    const skip = Math.max(0, Math.floor((daysBetween(e.startDay, from) - span) / step));
    for (let day = addDays(e.startDay, skip * step); day <= last; day = addDays(day, step)) take(day);
  } else if (e.repeat === "MONTHLY") {
    const [y, m, d] = e.startDay.split("-").map(Number);
    for (let i = 0; i < 1300; i++) {
      const first = new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 8);
      if (first + "01" > last) break;
      const day = validDay(first + pad(d)); // no 31st in this month: skipped
      if (day) take(day);
    }
  } else if (e.startDay <= to && e.endDay >= from) out.push(e.startDay);
  return out;
}

// What the store page draws: every event day by day, plus one line per day on which auctions end.
export function calendarView({ events, auctions = [], extra = [], products = new Map(), tz = DEFAULT_TZ, now = new Date(), monthsBack = 1, monthsAhead = 12 }) {
  const today = dayIn(now, tz);
  const [y, m] = today.split("-").map(Number);
  const from = new Date(Date.UTC(y, m - 1 - monthsBack, 1)).toISOString().slice(0, 10);
  const to = new Date(Date.UTC(y, m + monthsAhead, 0)).toISOString().slice(0, 10);
  const items = [];
  for (const e of events) {
    if (e.hidden) continue;
    const span = daysBetween(e.startDay, e.endDay);
    for (const start of occurrences(e, from, to)) {
      const end = addDays(start, span);
      const item = { id: `${e.id}-${start}`, kind: e.kind, title: e.title, start, end, time: timeLabel(e), at: e.startTime || "", notes: e.notes || "", location: e.location || "", link: e.link || "" };
      if (e.startTime) {
        const s = localToUtc(start, e.startTime, tz);
        const f = e.endTime ? localToUtc(end, e.endTime, tz) : span ? localToUtc(addDays(end, 1), "00:00", tz) : new Date(s.getTime() + 3_600_000);
        item.from = s.toISOString();
        item.to = f.toISOString();
      }
      if (e.productId || e.deal) {
        const startMs = Date.parse(item.from || localToUtc(start, "00:00", tz).toISOString());
        const endMs = item.from && (e.endTime || span) ? Date.parse(item.to) : localToUtc(addDays(end, 1), "00:00", tz).getTime();
        Object.assign(item, launchFields(e, products.get(e.productId), { startMs, endMs, now: now.getTime() }));
      }
      items.push(item);
    }
  }
  const byDay = new Map();
  for (const a of auctions) {
    if (!(new Date(a.endsAt) > now)) continue;
    const day = dayIn(a.endsAt, tz);
    if (day > to) continue;
    byDay.set(day, [...(byDay.get(day) || []), new Date(a.endsAt).getTime()]);
  }
  const hm = (ms) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms));
  for (const [day, ends] of byDay) {
    ends.sort((a, b) => a - b);
    const a = hm(ends[0]), b = hm(ends[ends.length - 1]);
    items.push({
      id: "auctions-" + day, kind: "AUCTION", title: ends.length === 1 ? "1 auction ends" : `${ends.length} auctions end`, start: day, end: day, at: a,
      time: clockLabel(a) + (a === b ? "" : " to " + clockLabel(b)), notes: "", link: "/collections/live-auctions",
      from: new Date(ends[0]).toISOString(), to: new Date(Math.max(ends[ends.length - 1], ends[0] + 900_000)).toISOString(),
    });
  }
  items.push(...extra.filter((e) => e.start <= to && e.end >= from));
  items.sort((a, b) => (a.start + a.at + a.title < b.start + b.at + b.title ? -1 : 1));
  const zone = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortGeneric" }).formatToParts(now).find((p) => p.type === "timeZoneName")?.value || "";
  return { today, from, to, zone, kinds: Object.fromEntries([...KINDS, AUCTION_KIND].map((k) => [k.key, { label: k.label, color: k.color }])), items: items.slice(0, 2000) };
}
