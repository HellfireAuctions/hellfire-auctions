import fs from "node:fs";
import { CALENDAR_WORDS } from "../app/calendar-i18n.js";
import { menuWith, toMenuInput } from "../app/store-menu.js";
import assert from "node:assert/strict";
import { PLANS } from "../app/plans.shared.js";
import { CALENDAR_LEVELS, SHOW_KINDS, eventsForPlan, keepLocked, planError, AUCTION_KIND, KINDS, readEvent, occurrences, calendarView, localToUtc, cleanLink, timeLabel, dayIn } from "../app/calendar-core.js";
import { checkUpload, readMedia } from "../app/calendar-media.js";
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
const ours = calendarPage({ settings: { heading: "x", intro: "x", enabled: true }, preview: true, view: calendarView({ events: [], now }) });
for (const mark of ["{{", "{%"]) assert.equal(html.split(mark).length, ours.split(mark).length, "only our own liquid tags");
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

// a picture or short video on an announcement
const vid = "gid://shopify/Video/42", pic = "gid://shopify/MediaImage/7";
const found = readMedia([{ id: vid, fileStatus: "READY", preview: { image: { url: "https://cdn.test/p.jpg" } }, sources: [{ url: "https://cdn.test/1080.mp4", mimeType: "video/mp4", height: 1080 }, { url: "https://cdn.test/480.mp4", mimeType: "video/mp4", height: 480 }, { url: "https://cdn.test/x.m3u8", mimeType: "application/x-mpegURL", height: 480 }] },
  { id: pic, fileStatus: "READY", image: { url: "https://cdn.test/a.jpg?v=1" } }, null, { id: "gid://shopify/Video/9", fileStatus: "PROCESSING", sources: [] }]);
const deal = ok({ title: "Deal of the day", kind: "DEAL", startDay: "2026-12-28", allDay: "1", mediaId: vid });
assert.equal(calendarView({ events: [deal], media: found, now }).items[0].video, "https://cdn.test/480.mp4");
assert.equal(calendarView({ events: [{ ...deal, mediaId: pic }], media: found, now }).items[0].media, "https://cdn.test/a.jpg?v=1&width=1000");
assert.equal(found.get("gid://shopify/Video/9").ready, false);
assert.equal(calendarView({ events: [deal], now }).items[0].title, "Deal of the day", "still shows if the picture can't be read");
assert.equal(ok({ ...base, mediaId: "javascript:1" }).mediaId, null);
assert.equal(checkUpload({ type: "video/mp4", size: 5e6 }).resource, "VIDEO");
assert.equal(checkUpload({ type: "image/jpeg", size: 5e6 }).resource, "IMAGE");
for (const bad of [{ type: "text/html", size: 5 }, { type: "image/svg+xml", size: 5 }, { type: "image/png", size: 3e7 }, { type: "video/mp4", size: 0 }]) assert.ok(checkUpload(bad).error);

// every language has every word, with the same blanks to fill in
const words = Object.values(CALENDAR_WORDS);
assert.equal(words.length, 6);
const blanks = (t) => (t.match(/\{\w\}/g) || []).sort().join();
for (const w of words) {
  assert.deepEqual(Object.keys(w), Object.keys(words[0]));
  for (const [en, t] of Object.entries(w)) { assert.equal(blanks(en), blanks(t), t); assert.ok(!/[<>"%]/.test(t), t); }
}
for (const k of [...KINDS, AUCTION_KIND]) assert.ok(words[0][k.label], k.label + " is translated");
const source = calendarPage.toString() + fs.readFileSync(new URL("../app/calendar-page.js", import.meta.url), "utf8");
for (const [, w] of source.matchAll(/\bT\("([^"]+)"/g)) assert.ok(words[0][w], w + " is translated");

// the store's menu: found in submenus, and every link already there survives
const menu = [{ id: "1", title: "Home", type: "FRONTPAGE", url: "/", items: [] }, { id: "2", title: "Shop", type: "COLLECTION", resourceId: "gid://c/1", url: "/collections/x", tags: ["a"], items: [{ id: "3", title: "Dates", type: "HTTP", url: "https://s.test/apps/hellfire-auctions/calendar", items: [] }] }];
assert.ok(menuWith(menu, "/apps/hellfire-auctions/calendar"));
assert.ok(!menuWith(menu.slice(0, 1), "/apps/hellfire-auctions/calendar") && !menuWith(null, "/x"));
assert.deepEqual(toMenuInput(menu), menu);
// what each plan's calendar can do
const { SIMPLE, FULL, ALL } = CALENDAR_LEVELS;
assert.deepEqual([PLANS.SPARK.calendar, PLANS.BLAZE.calendar, PLANS.INFERNO.calendar], ["SIMPLE", "FULL", "ALL"]);
const jan = (n, more = {}) => ({ id: "j" + n, ...ok({ title: "E" + n, startDay: `2027-01-0${n}`, allDay: "1" }), id2: n, ...more, ...{ id: "j" + n } });
const three = [jan(1), jan(2), jan(3)];
assert.match(planError(jan(4), null, three, SIMPLE), /3 events in a month/);
assert.equal(planError(jan(4), null, three.slice(0, 2), SIMPLE), null);
assert.equal(planError({ ...jan(4), startDay: "2027-02-01" }, null, three, SIMPLE), null, "another month has room");
assert.equal(planError(jan(3), jan(3), three, SIMPLE), null, "an event already in a full month can still be edited");
assert.match(planError({ ...jan(3), startDay: "2027-01-09" }, { ...jan(3), startDay: "2027-02-09" }, three, SIMPLE), /full/, "moving one into a full month");
for (const many of [FULL, ALL]) assert.equal(planError(jan(4), null, three, many), null);
for (const kind of SHOW_KINDS) {
  assert.match(planError(jan(1, { kind }), null, [], SIMPLE), /Inferno/);
  assert.match(planError(jan(1, { kind }), null, [], FULL), /Inferno/);
  assert.equal(planError(jan(1, { kind }), jan(1, { kind }), [], FULL), null, "one made before can still be corrected");
  assert.equal(planError(jan(1, { kind }), null, [], ALL), null);
}
const rich = jan(1, { repeat: "WEEKLY", link: "https://x.test/", mediaId: pic });
assert.deepEqual([keepLocked({ link: "https://new.test", repeat: "MONTHLY", mediaId: vid }, rich, SIMPLE)].map((e) => [e.link, e.repeat, e.mediaId])[0], ["https://x.test/", "WEEKLY", pic], "editing on the free plan never erases them");
assert.equal(readEvent(keepLocked({ ...base, link: "https://new.test", repeat: "WEEKLY", mediaId: vid }, null, SIMPLE)).event.link, null);
assert.deepEqual(keepLocked(rich, null, FULL), rich);
const mix = [jan(5), jan(4), rich, jan(2, { kind: "LIVE" }), jan(3, { hidden: true }), jan(6)];
assert.deepEqual(eventsForPlan(mix, SIMPLE).map((e) => e.id), ["j1", "j4", "j5"], "the first three that can show");
assert.deepEqual([eventsForPlan(mix, SIMPLE)[0]].map((e) => [e.link, e.repeat, e.mediaId])[0], [null, "NONE", null]);
assert.deepEqual(eventsForPlan(mix, FULL).map((e) => e.id), ["j5", "j4", "j1", "j3", "j6"]);
assert.deepEqual(eventsForPlan(mix, ALL), mix, "the top plan changes nothing");
console.log("calendar: all good");
