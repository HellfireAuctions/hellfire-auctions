import assert from "node:assert/strict";
import { readEvent, occurrences, calendarView, localToUtc, cleanLink, timeLabel, dayIn } from "../app/calendar-core.js";
import { readProducts } from "../app/launch-core.js";
import { giveawayItems } from "../app/giveaways.js";
import { parseText, plainText } from "../app/calendar-text.js";
import { calendarPage } from "../app/calendar-page.js";

const ok = (x) => { const r = readEvent(x); assert.equal(r.error, undefined, r.error); return { id: "e1", ...r.event }; };
const base = { title: " New  Year ", startDay: "2026-12-31", startTime: "20:58" };

// what the owner types
assert.equal(ok(base).title, "New Year");
assert.equal(ok(base).endDay, "2026-12-31");
assert.match(readEvent({ ...base, title: " " }).error, /title/);
assert.match(readEvent({ ...base, startDay: "2026-02-30" }).error, /start date/);
assert.match(readEvent({ ...base, endDay: "2026-12-30" }).error, /before the start date/);
assert.match(readEvent({ ...base, startTime: "" }).error, /start time/);
assert.match(readEvent({ ...base, endTime: "01:00" }).error, /past midnight/);
assert.equal(ok({ ...base, endDay: "2027-01-01", endTime: "01:00" }).endTime, "01:00");
assert.equal(ok({ ...base, allDay: "1" }).startTime, null);
assert.match(readEvent({ ...base, repeat: "WEEKLY", endDay: "2027-01-08" }).error, /longer/);
assert.equal(ok({ ...base, kind: "HACK", repeat: "HACK" }).kind, "EVENT");

// links
assert.equal(cleanLink("live.hellfirefrags.com/games"), "https://live.hellfirefrags.com/games");
assert.equal(cleanLink("/collections/live-auctions"), "/collections/live-auctions");
for (const bad of ["javascript:alert(1)", "//evil.com", "data:text/html,x", "hello there", "nonsense"]) assert.equal(cleanLink(bad), null, bad);

// repeats
const weekly = ok({ title: "Show", startDay: "2026-12-04", startTime: "20:00", repeat: "WEEKLY", repeatUntil: "2027-01-08" });
assert.deepEqual(occurrences(weekly, "2026-12-20", "2027-06-01"), ["2026-12-25", "2027-01-01", "2027-01-08"]);
assert.deepEqual(occurrences(ok({ title: "M", startDay: "2027-01-31", allDay: "1", repeat: "MONTHLY" }), "2027-01-01", "2027-05-31"), ["2027-01-31", "2027-03-31", "2027-05-31"]);
assert.deepEqual(occurrences(ok({ title: "S", startDay: "2026-12-30", endDay: "2027-01-03", allDay: "1" }), "2027-01-02", "2027-02-01"), ["2026-12-30"]);
assert.deepEqual(occurrences(ok({ title: "B", startDay: "2026-01-02", allDay: "1", repeat: "BIWEEKLY" }), "2026-12-20", "2027-01-05"), ["2027-01-01"]);

// an 8 PM show stays 8 PM across the clock change (Mar 14, 2027), and lands on the store's own day
assert.equal(localToUtc("2027-03-12", "20:00").toISOString(), "2027-03-13T01:00:00.000Z");
assert.equal(localToUtc("2027-03-19", "20:00").toISOString(), "2027-03-20T00:00:00.000Z");
assert.equal(dayIn("2027-01-01T02:05:00Z"), "2026-12-31");
assert.equal(timeLabel(ok({ ...base, endTime: "21:30" })), "8:58 PM to 9:30 PM");
assert.equal(timeLabel(ok({ ...base, startTime: "00:00" })), "12 AM");

// the page's data
const now = new Date("2026-12-27T20:00:00Z");
const view = calendarView({ events: [ok(base), weekly], now, auctions: [
  { endsAt: "2026-12-29T01:00:00Z" }, { endsAt: "2026-12-29T01:30:00Z" }, { endsAt: "2026-12-26T01:00:00Z" },
] });
assert.equal(view.today, "2026-12-27");
const auctions = view.items.filter((i) => i.kind === "AUCTION");
assert.equal(auctions.length, 1);
assert.deepEqual([auctions[0].start, auctions[0].title, auctions[0].time], ["2026-12-28", "2 auctions end", "8 PM to 8:30 PM"]);
assert.equal(view.items.filter((i) => i.title === "Show").length, 6);
assert.equal(view.items.find((i) => i.title === "New Year").from, "2027-01-01T01:58:00.000Z");

// the owner's words can never run as Liquid or HTML
const nasty = ok({ ...base, title: "{{ shop.email }}</script><img src=x onerror=alert(1)>", notes: "{% endraw %}{{ customer }}" });
const html = calendarPage({ settings: { heading: "{{ shop.email }}<b>", intro: "{% raw %}", enabled: true }, preview: true, view: calendarView({ events: [nasty], now }) });
assert.ok(!html.includes("{{"), "no liquid output tags");
assert.equal(html.match(/\{%/g).length, 3, "only our own liquid tags");
assert.ok(!html.includes("onerror=alert"));

// a week's shipping list: a long body of names keeps every line
const list = ok({ title: "Shipping OUT Monday 1/11/27", kind: "SHIPPING", startDay: "2027-01-11", startTime: "08:30", endTime: "16:30", notes: "<c><b>WEATHER PERMITTING</b>\r\n\r\n" + Array.from({ length: 300 }, (_, i) => "Name" + i).join("\r\n\r\n") });
assert.equal(parseText(list.notes).length, 601);
assert.deepEqual(parseText(list.notes)[0], { center: true, runs: [{ text: "WEATHER PERMITTING", b: true, i: false }] });
assert.equal(plainText("<b>a</b> <i>b</i>"), "a b");
assert.match(readEvent({ ...base, notes: "x".repeat(20001) }).error, /too long/);
assert.equal(calendarView({ events: [{ ...list, hidden: true }], now }).items.length, 0, "a hidden event never reaches shoppers");

// giveaways from the games page
const feed = { game: { id: "abc", type: "zombie", closeAt: 1798768680000, startAt: 1798769100000, prizes: ["Torch <b>x"], photos: ["5b3a9ee53cdaf408"], over: false }, past: [{ at: 1798164305194, type: "rumble", prize: "Free Frag", winner: "Mark N." }], names: ["Secret Person"], run: null };
const games = giveawayItems(feed, "https://x.test/games", "America/New_York", now.getTime());
assert.deepEqual([games[0].start, games[0].title, games[0].time, games[0].closesText], ["2026-12-31", "Zombie Apocalypse giveaway", "9:05 PM", "Thursday, December 31 at 8:58 PM"]);
assert.ok(!JSON.stringify(games).includes("Secret") && !JSON.stringify(games).includes("<b>x"));
assert.equal(games[1].start, "2026-12-24"); // 9:05 PM Eastern is still that evening
assert.equal(giveawayItems(feed, "b", "America/New_York", 1798768680001)[0].closes, undefined, "no Enter button once entries close");
for (const bad of [null, {}, { game: null }, { game: { startAt: "x" }, past: "no" }, { past: [null, {}] }]) assert.deepEqual(giveawayItems(bad, "b", "America/New_York"), []);
assert.equal(calendarView({ events: [], extra: games, now }).items.length, 2);

// a product launch: nothing about the price or the address leaks before the moment, everything shows after
const pid = "gid://shopify/Product/42";
const node = { id: pid, title: "Dragon Soul Torch", handle: "dragon", status: "ACTIVE", onlineStoreUrl: "https://s.test/products/dragon", tracksInventory: true, totalInventory: 3, featuredMedia: { preview: { image: { url: "https://cdn.test/a.jpg?v=1" } } },
  priceRangeV2: { minVariantPrice: { amount: "99.0", currencyCode: "USD" }, maxVariantPrice: { amount: "99.0" } }, compareAtPriceRange: { maxVariantCompareAtPrice: { amount: "125.0" } },
  media: { nodes: [{ mediaContentType: "IMAGE" }, { mediaContentType: "VIDEO", preview: { image: { url: "https://cdn.test/p.jpg" } }, sources: [{ url: "https://cdn.test/1080.mp4", mimeType: "video/mp4", height: 1080 }, { url: "https://cdn.test/480.mp4", mimeType: "video/mp4", height: 480 }, { url: "https://cdn.test/x.m3u8", mimeType: "application/x-mpegURL", height: 480 }] }] } };
const drop = ok({ title: "Dragon Soul drop", kind: "LAUNCH", startDay: "2026-12-28", startTime: "20:00", productId: pid, deal: "%20 off" });
const at = (iso, e = drop, n = node) => calendarView({ events: [e], products: readProducts([n]), now: new Date(iso) }).items[0];
const before = at("2026-12-28T20:00:00Z"), after = at("2026-12-29T01:00:01Z");
assert.equal(before.video, "https://cdn.test/480.mp4");
assert.ok(!before.live && before.price === undefined && !JSON.stringify(before).includes("/products/"));
assert.deepEqual([after.live, after.price, after.was, after.link, after.soldOut], [true, 99, 125, "/products/dragon", false]);
assert.equal(at("2026-12-29T01:00:01Z", drop, { ...node, status: "DRAFT", onlineStoreUrl: null }).price, undefined, "a draft never gets a button");
const deal = ok({ title: "Deal", kind: "DEAL", startDay: "2026-12-28", allDay: "1", productId: pid });
assert.equal(at("2026-12-28T05:00:01Z", deal).live, true);
assert.equal(at("2026-12-29T05:00:01Z", deal).ended, true);
assert.equal(ok({ ...base, productId: "javascript:1" }).productId, null);
assert.equal(calendarView({ events: [drop], now }).items[0].title, "Dragon Soul drop", "still shows if Shopify can't be reached");
console.log("calendar: all good");
