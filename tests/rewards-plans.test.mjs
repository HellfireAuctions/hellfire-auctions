import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PLANS } from "../app/plans.shared.js";
import { creditOptions, moneyScale, normalizeProgram, referralDecision, startingProgram } from "../app/rewards-core.js";
import { REWARDS_EMAILS, REWARDS_LANGS, REWARDS_NOTES, REWARDS_WORDS, liquidText, localizeView, rewardsLang, translateReply } from "../app/rewards-i18n.js";

test("Rewards comes with every paid plan and not with the free one", () => {
  assert.equal(PLANS.SPARK.rewards, false);
  assert.equal(PLANS.BLAZE.rewards, true);
  assert.equal(PLANS.INFERNO.rewards, true);
});

test("every way in checks the plan", () => {
  const server = fs.readFileSync(new URL("../app/rewards.server.js", import.meta.url), "utf8");
  assert.match(server, /row\?\.enabled && \(await rewardsPaid\(shop\)\) \? normalizeProgram/);
  assert.equal((server.match(/!program\.enabled \|\| !\(await rewardsPaid\(shop\)\)/g) || []).length, 2); // the panel and cashing in
  assert.match(server, /setBirthday[^]{0,120}activeProgram/);
  // a database problem must never look like the free plan (an order's points would be lost)
  assert.match(server, /readShopPlan\(shop\)/);
  assert.doesNotMatch(server, /getShopPlan/);
  const page = fs.readFileSync(new URL("../app/routes/app.rewards.jsx", import.meta.url), "utf8");
  assert.equal((page.match(/!\(await rewardsPaid\(shop\)\)/g) || []).length, 2); // showing the page and saving on it
});

test("money: dollars, euros and pounds unchanged; weak currencies sized for their own money", () => {
  for (const c of ["USD", "EUR", "GBP", "CAD", "AUD", undefined, ""]) assert.equal(moneyScale(c), 1);
  assert.deepEqual(startingProgram("USD"), normalizeProgram({}));
  assert.equal(startingProgram("JPY").winBonus, 5000);
  assert.equal(startingProgram("JPY").tiers[1].minSpend, 100000);
  assert.deepEqual(creditOptions(20000, startingProgram("JPY"), [100, 500]).map((o) => [o.cost, o.affordable]), [[10000, true], [50000, false]]);
  const r = { referrer: { customerId: "1" }, friendId: "2", friendEmail: "a@b.c", friendOrderedBefore: false };
  assert.equal(referralDecision({ ...r, amount: 10 }).ok, true);
  assert.equal(referralDecision({ ...r, amount: 10, minOrder: 1000 }).ok, false);
});

const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
test("six languages, every line translated, same blanks", () => {
  for (const dict of [REWARDS_WORDS, REWARDS_NOTES, REWARDS_EMAILS]) {
    for (const lang of REWARDS_LANGS) for (const [en, to] of Object.entries(dict[lang])) {
      assert.ok(to, `${lang}: ${en}`);
      assert.equal(holes(to), holes(en), `${lang}: ${en}`);
    }
  }
  const js = fs.readFileSync(new URL("../extensions/hellfire-auctions-storefront/assets/rewards.js", import.meta.url), "utf8");
  for (const m of js.matchAll(/\bT\("((?:[^"\\]|\\.)*)"/g)) assert.ok(REWARDS_WORDS.es[JSON.parse(`"${m[1]}"`)], m[1]);
});

test("a shopper's language", () => {
  assert.equal(rewardsLang("es-MX"), "es");
  assert.equal(rewardsLang("en"), null);
  assert.equal(rewardsLang("ja"), null);
  const v = { enabled: true, history: [{ kind: "order", note: "Order #7" }, { kind: "adjust", note: "Order pizza" }], tiers: [{ name: "Bronze", perk: "Points on every order" }, { name: "Shark", perk: "Free ice" }] };
  assert.equal(localizeView(v, "en"), v);
  const es = localizeView(v, "es");
  assert.equal(es.history[0].note, "Pedido #7");
  assert.equal(es.history[1].note, "Order pizza"); // the owner's own words stay
  assert.deepEqual(es.tiers.map((t) => [t.name, t.perk]), [["Bronze", "Puntos en cada pedido"], ["Shark", "Free ice"]]);
  assert.equal(translateReply("de", "Not enough points yet."), "Sie haben noch nicht genug Punkte.");
  assert.equal(translateReply(null, "Not enough points yet."), "Not enough points yet.");
  assert.equal(translateReply("de", "something new"), "something new");
  assert.match(liquidText("Loading your rewards…"), /when 'nl'.*else %\}Loading your rewards…\{% endcase/s);
});
