import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { PLANS } from "../app/plans.shared.js";
import { MAX_NAMES, drawCalendarItems, drawState, entrantsOf, phaseOf, publicName, readGiveaway, readNames, readQuick, shuffle, timing, winnerKeys } from "../app/draws-core.js";
import { DRAW_EMAILS, DRAW_LANGS, DRAW_WORDS } from "../app/draws-i18n.js";
import { drawPage, noDraw } from "../app/draw-page.js";
import { calendarView } from "../app/calendar-core.js";

const NOW = Date.parse("2027-01-05T15:00:00Z"), TZ = "America/New_York";
const good = { game: "DUCK", prize: "$50 gift card", closeDay: "2027-01-06", closeTime: "20:00", gap: "5", winners: "1", seconds: "30" };
const src = (f) => fs.readFileSync(new URL("../app/" + f, import.meta.url), "utf8");

test("only the Inferno plan has giveaways", () => {
  assert.deepEqual([PLANS.SPARK.giveaways, PLANS.BLAZE.giveaways, PLANS.INFERNO.giveaways], [false, false, true]);
  const server = src("draws.server.js");
  for (const fn of ["saveDraw", "quickDraw"]) assert.match(server, new RegExp(`function ${fn}\\([^)]*\\) \\{\\n  if \\(!\\(await drawsPaid\\(shop\\)\\)\\)`));
});

test("names: one per line or with commas, cleaned, repeats kept", () => {
  assert.deepEqual(readNames("Ann\r\n  Bob  Lee \n\n<b>Cy</b>\nAnn"), ["Ann", "Bob Lee", "b Cy /b", "Ann"]);
  assert.deepEqual(readNames("Ann, Bob; Cy"), ["Ann", "Bob", "Cy"]);
  assert.deepEqual(readNames("Lee, Ann\nRay, Bob"), ["Lee, Ann", "Ray, Bob"]);
  assert.equal(readNames("x\n".repeat(5000)).length, MAX_NAMES + 1);
  assert.equal(readNames("a\u202eb").join(), "a b");
});

test("other shoppers never see a full last name or an email", () => {
  assert.equal(publicName({ firstName: "Marcus", lastName: "Thompson" }), "Marcus T.");
  assert.equal(publicName({ firstName: "Marcus" }), "Marcus");
  assert.equal(publicName({ lastName: "Thompson" }), "T.");
  assert.equal(publicName({ firstName: "me@mail.com", id: "123456789" }), "#6789");
  assert.equal(publicName({}), "#0000");
});

test("the form", () => {
  const { giveaway: g } = readGiveaway(good, TZ, NOW);
  assert.equal(g.closesAt.toISOString(), "2027-01-07T01:00:00.000Z");
  assert.equal(g.playsAt.toISOString(), "2027-01-07T01:05:00.000Z");
  assert.equal(readGiveaway({ ...good, game: "WHEEL", winners: "99" }, TZ, NOW).giveaway.winners, 10);
  assert.equal(readGiveaway({ ...good, game: "WHEEL" }, TZ, NOW).giveaway.seconds, 9);
  for (const bad of [{ game: "x" }, { prize: " " }, { closeDay: "2027-02-31" }, { closeTime: "" }, { closeDay: "2027-01-04" }, { closeDay: "2028-01-04" }, { names: "x\n".repeat(3000) }]) assert.ok(readGiveaway({ ...good, ...bad }, TZ, NOW).error, JSON.stringify(bad).slice(0, 40));
  assert.ok(readQuick({ game: "WHEEL", names: "one" }).error);
  assert.equal(readQuick({ game: "WHEEL", names: "one\ntwo", winners: 5 }).giveaway.winners, 2);
});

test("the draw is fair: everybody wins equally often", () => {
  const list = ["a", "b", "c", "d", "e"], wins = {}, runs = 50_000;
  for (let i = 0; i < runs; i++) { const o = shuffle(list, (n) => crypto.randomInt(n)); assert.equal(new Set(o).size, 5); wins[o[0]] = (wins[o[0]] || 0) + 1; }
  // chi-square with 4 degrees of freedom: over 30 would happen by luck about 5 times in a million
  const chi = list.reduce((s, k) => s + (wins[k] - runs / 5) ** 2 / (runs / 5), 0);
  assert.ok(chi < 30, `uneven: ${JSON.stringify(wins)}`);
  assert.deepEqual(list, ["a", "b", "c", "d", "e"]);
});

const g = { id: "g1", game: "DUCK", prize: "Prize", names: ["Pat", "Pat"], winners: 2, seconds: 30, closesAt: new Date(NOW + 1000), playsAt: new Date(NOW + 5000) };
const entries = [{ id: "c1", name: "Ann B.", customerId: "11" }, { id: "c2", name: "Cy D.", customerId: "22" }];
test("what a page is told, before and after", () => {
  const all = entrantsOf(g, entries);
  const before = drawState(g, all, { customerId: "22", now: NOW });
  assert.deepEqual([before.phase, before.names, before.me, before.order], ["OPEN", ["Pat", "Pat", "Ann B.", "Cy D."], 3, undefined]);
  assert.equal(drawState(g, all, { customerId: "99", now: NOW }).me, -1);
  assert.equal(phaseOf(g, NOW + 2000), "CLOSED");
  const drawn = { ...g, drawnAt: new Date(NOW), startsAt: new Date(NOW + 8000), result: { order: ["c2", "n1", "c1", "n0"], passed: [], seed: 5 } };
  // somebody whose entry landed a moment too late is not in it and moves nobody
  const after = drawState(drawn, [...all, { key: "c9", name: "Late", customerId: "9" }], { customerId: "9", now: NOW });
  assert.deepEqual([after.order, after.final, after.me, after.names.length, after.phase], [[3, 1, 2, 0], [3, 1], -1, 4, "PLAYING"]);
  assert.equal(phaseOf({ ...drawn, count: 2 }, NOW + 8000 + timing("DUCK", 30, 2).total), "DONE");
  assert.ok(!JSON.stringify(after).includes("customerId"));
});

test("next in line, in the order they came home", () => {
  const result = { order: ["a", "b", "c", "d"], passed: ["a"] };
  assert.deepEqual(winnerKeys(result, 2), ["b", "c"]);
  assert.deepEqual(winnerKeys({ order: ["a"], passed: ["a"] }, 2), []);
  assert.deepEqual(winnerKeys(null, 2), []);
});

test("they show on the store calendar", () => {
  const items = drawCalendarItems([{ ...g, mediaId: null }, { ...g, id: "g2", drawnAt: new Date(NOW), won: ["Ann B."] }], TZ);
  assert.equal(items[0].closes, g.closesAt.toISOString());
  assert.equal(items[0].link, "/apps/hellfire-auctions/giveaway?g=g1");
  assert.equal(items[1].closes, undefined);
  assert.match(items[1].notes, /Ann B\./);
  assert.equal(calendarView({ events: [], extra: items, tz: TZ, now: new Date(NOW) }).items.length, 2);
});

test("seven languages, nothing missing", () => {
  const blanks = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const dict of [DRAW_WORDS, DRAW_EMAILS]) for (const lang of DRAW_LANGS) for (const [en, to] of Object.entries(dict[lang])) { assert.ok(to, `${lang}: ${en}`); assert.equal(blanks(to), blanks(en), `${lang}: ${en}`); }
  const page = src("draw-page.js");
  for (const m of page.matchAll(/\bT\("((?:[^"\\]|\\.)*)"/g)) assert.ok(DRAW_WORDS.es[m[1]], m[1]);
  for (const m of page.matchAll(/(?:closed|full|blocked): "([^"]+)"/g)) assert.ok(DRAW_WORDS.es[m[1]], m[1]);
});

test("nothing anybody typed can become code on the page", () => {
  const evil = "</script><script>alert(1)</script>{% endraw %}{{ shop }}";
  const html = drawPage({ state: drawState({ ...g, prize: evil, details: evil, names: [evil] }, [{ key: "n0", name: evil }], { now: NOW }), signedIn: true });
  assert.ok(!html.includes("alert(1)"));
  assert.equal(html.split("{% endraw %}").length, 2);
  assert.match(noDraw(), /layout 'theme'/);
});

test("his own games stay his own", () => {
  for (const f of ["draws-core.js", "draws.server.js", "draw-player.js", "draw-page.js", "routes/app.giveaways.jsx"]) assert.doesNotMatch(src(f), /zombie|rumble|scientist|alien|live\.hellfirefrags|flame/i, f);
});
