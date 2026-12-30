import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { PLANS } from "../app/plans.shared.js";
import { chances, livePrizes, pickFrom, prizeLabel, prizeNote, readPrizes, scopesFor, startingPrizes, wheelSlices } from "../app/store-wheel-core.js";
import { WHEEL_LANGS, WHEEL_WORDS, wheelT } from "../app/store-wheel-i18n.js";
import { storeWheelPage, wheelNotice } from "../app/store-wheel-page.js";

const src = (f) => fs.readFileSync(new URL("../app/" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const P = (type, odds, value = null, text = "") => ({ type, odds, value, text });

test("only the Inferno plan has the wheel", () => {
  assert.deepEqual([PLANS.SPARK.wheel, PLANS.BLAZE.wheel, PLANS.INFERNO.wheel], [false, false, true]);
  assert.deepEqual([PLANS.SPARK.carts, PLANS.BLAZE.carts, PLANS.INFERNO.carts], [false, false, true]); // Live Carts too
  assert.equal((src("live-carts.server.js").match(/!s\.enabled \|\| !s\.paid/g) || []).length, 2);
  assert.match(src("store-wheel.server.js"), /!wheel\.enabled \|\| !\(await storeWheelPaid\(shop\)\)/);
  assert.match(src("store-wheel.server.js"), /!ownWheel\(s\)/); // Hellfire Frags keeps its own
});

test("the owner's prizes are checked", () => {
  const ok = readPrizes([P("percent", 30, 10), P("gift", 5, null, " <b>Hat</b> "), P("again", 10)]).prizes;
  assert.deepEqual(ok.map((p) => [p.id, p.type, p.value, p.text]), [["p1", "percent", 10, ""], ["p2", "gift", null, "b Hat /b"], ["p3", "again", null, ""]]);
  assert.deepEqual(readPrizes([{ ...P("shipping", 1), id: "p2" }, { ...P("shipping", 1), id: "p2" }, P("shipping", 1)]).prizes.map((p) => p.id), ["p2", "p1", "p3"]);
  for (const bad of [[], [P("percent", 1, 10)], [P("percent", 1, 101), P("shipping", 1)], [P("percent", 1, 0), P("shipping", 1)], [P("gift", 1), P("shipping", 1)], [P("amount", 1, ""), P("shipping", 1)], [P("x", 1), P("shipping", 1)],
    [P("shipping", 0), P("shipping", 1)], [P("shipping", "a"), P("shipping", 1)], [P("shipping", 1), P("shipping", 1), P("again", 5)], [P("shipping", 9), P("shipping", 9), P("again", 1), P("again", 1)], Array(9).fill(P("shipping", 1)), null]) assert.ok(readPrizes(bad).error, JSON.stringify(bad));
  assert.ok(!readPrizes(startingPrizes(1)).error);
  assert.equal(startingPrizes(100)[2].value, 500);
});

test("points are only a prize while Rewards is on", () => {
  const list = readPrizes([P("points", 5, 100), P("percent", 5, 10)]).prizes;
  assert.equal(livePrizes(list).length, 1); assert.equal(livePrizes(list, { rewards: true }).length, 2);
  assert.deepEqual(livePrizes([P("points", 1, 1), P("again", 1)]), []);
});

test("every slice is exactly as wide as its real chance, and the same prize never sits side by side", () => {
  for (const odds of [[40, 25, 20, 10, 5], [50, 50], [1, 1, 1, 1, 1, 1, 1, 1], [90, 5, 5], [0.1, 1000], [30, 30, 40]]) {
    const prizes = odds.map((o, i) => ({ id: "p" + i, type: "shipping", odds: o })), s = wheelSlices(prizes), share = chances(prizes);
    share.forEach((c, i) => assert.ok(Math.abs(s.filter((x) => x.prize === i).reduce((n, x) => n + x.size, 0) - c) < 1e-9));
    if (Math.max(...share) <= 0.5) s.forEach((x, i) => assert.notEqual(x.prize, s[(i + 1) % s.length].prize, `${odds}: ${s.map((y) => y.prize)}`));
  }
});

test("prizes come up as often as the wheel says", () => {
  const prizes = startingPrizes(1), runs = 60_000, got = {};
  for (let i = 0; i < runs; i++) { const p = pickFrom(prizes, crypto.randomInt(0, 2 ** 32) / 2 ** 32); got[p.id] = (got[p.id] || 0) + 1; }
  const chi = prizes.reduce((n, p, i) => { const want = chances(prizes)[i] * runs; return n + (got[p.id] - want) ** 2 / want; }, 0);
  assert.ok(chi < 30, JSON.stringify(got));
  assert.equal(pickFrom(prizes, 0).id, "p1"); assert.equal(pickFrom(prizes, 0.9999999).id, "p5");
});

test("labels in the shopper's own language and money", () => {
  const T = wheelT("en");
  assert.equal(prizeLabel(P("percent", 1, 10), T, "en-US", "USD"), "10% off");
  assert.equal(prizeLabel(P("amount", 1, 5), T, "en-US", "USD"), "$5 off");
  assert.equal(prizeLabel(P("credit", 1, 7.5), T, "en-US", "USD"), "$7.50 store credit");
  assert.equal(prizeLabel(P("amount", 1, 500), T, "ja-JP", "JPY").replace(/^\D/, ""), "500 off");
  assert.match(prizeLabel(P("credit", 1, 5), wheelT("fr"), "fr-FR", "EUR"), /5\s€ de crédit en boutique/);
  assert.equal(prizeLabel(P("gift", 1, null, "Hat"), wheelT("de"), "de", "EUR"), "Hat");
});

test("what the shopper is told", () => {
  const T = wheelT("en"), day = () => "May 1";
  assert.match(prizeNote({ type: "percent", code: "WIN-1", until: 5, delivered: true }, T, day), /good through May 1/);
  assert.doesNotMatch(prizeNote({ type: "percent", code: "WIN-1", delivered: true }, T, day), /through/);
  assert.match(prizeNote({ type: "credit", delivered: false }, T, day), /by hand/);
  assert.match(prizeNote({ type: "gift", shipped: true, delivered: true }, T, day), /already shipped/);
});

test("only the permissions the prizes need", () => {
  assert.deepEqual(scopesFor([P("percent", 1, 5)]), ["read_orders", "write_discounts"]);
  assert.deepEqual(scopesFor([P("credit", 1, 5), P("gift", 1)]), ["read_orders", "write_store_credit_account_transactions", "write_orders"]);
});

test("seven languages, nothing missing", () => {
  const blanks = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const lang of WHEEL_LANGS) for (const [en, to] of Object.entries(WHEEL_WORDS[lang])) { assert.ok(to, `${lang}: ${en}`); assert.equal(blanks(to), blanks(en), `${lang}: ${en}`); }
  for (const f of ["store-wheel-page.js", "store-wheel-core.js", "routes/api.proxy.spin.jsx"]) for (const m of src(f).matchAll(/\b(?:T|wheelNotice)\((?:[\w.]+ \? )?"((?:[^"\\]|\\.)*)"(?: : "((?:[^"\\]|\\.)*)")?/g)) for (const s of [m[1], m[2]]) if (s) assert.ok(WHEEL_WORDS.es[s], `${f}: ${s}`);
  for (const m of src("store-wheel.server.js").matchAll(/error: "([^"]+)"/g)) assert.ok(WHEEL_WORDS.es[m[1]], m[1]);
});

test("nothing anybody typed can become code on the page", () => {
  const evil = "</script><script>alert(1)</script>{% endraw %}";
  const html = storeWheelPage({ demo: true, currency: "USD", code: "", info: null, prizes: [{ id: "p1", type: "gift", text: evil }], slices: [{ prize: 0, size: 1 }] });
  assert.ok(!html.includes("alert(1)")); assert.equal(html.split("{% endraw %}").length, 2);
  assert.match(wheelNotice("We couldn't find that spin."), /layout 'theme'/);
});
