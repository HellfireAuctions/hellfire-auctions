import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeProgram, normalizeTiers, tierFor, pointsForOrder, pointsForRefund,
  creditOptions, pointsValue, isoWeek, updateStreak, earnableAmount,
} from "../app/rewards-core.js";

test("defaults: 1 point per $1, 100 points = $1 (500 points = $5)", () => {
  const p = normalizeProgram({});
  assert.equal(p.pointsPerDollar, 1);
  assert.equal(p.pointsPerCredit, 100);
  assert.equal(p.enabled, false);
  assert.equal(pointsValue(1240, p), 12.4);
  assert.equal(pointsValue(500, p), 5);
});

test("bad settings are cleaned, never trusted", () => {
  const p = normalizeProgram({ pointsPerDollar: -5, pointsPerCredit: 0, streakWeeks: 999, tiers: [{ name: "" }] });
  assert.equal(p.pointsPerDollar, 0);
  assert.equal(p.pointsPerCredit, 1);
  assert.equal(p.streakWeeks, 52);
  assert.equal(p.tiers[0].name, "Bronze");
});

test("tiers sort and the first always starts at 0", () => {
  const t = normalizeTiers([{ name: "Gold", minPoints: 2000 }, { name: "Base", minPoints: 50 }, { name: "Mid", minPoints: 1000, multiplier: 99 }]);
  assert.deepEqual(t.map((x) => x.name), ["Base", "Mid", "Gold"]);
  assert.equal(t[0].minPoints, 0);
  assert.equal(t[1].multiplier, 5);
});

test("tier and distance to next", () => {
  const r = tierFor(1240, undefined);
  assert.equal(r.tier.name, "Silver");
  assert.equal(r.next.name, "Gold");
  assert.equal(r.toNext, 760);
  assert.equal(tierFor(5000).next, null);
});

test("order points: whole dollars times tier multiplier", () => {
  assert.equal(pointsForOrder(85.99, {}, 0), 85);
  assert.equal(pointsForOrder(85.99, {}, 1500), 106); // Silver 1.25x
  assert.equal(pointsForOrder(0.99, {}, 0), 0);
  assert.equal(pointsForOrder("junk", {}, 0), 0);
});

test("refunds take back the same share of points", () => {
  assert.equal(pointsForRefund(50, 100, 106), 53);
  assert.equal(pointsForRefund(500, 100, 106), 106); // never more than the order earned
  assert.equal(pointsForRefund(10, 0, 10), 0);
});

test("credit options show what is affordable", () => {
  const o = creditOptions(1240, {});
  assert.deepEqual(o.slice(0, 3).map((x) => [x.dollars, x.affordable, x.short]), [[1, true, 0], [2, true, 0], [5, true, 0]]); // $5 = 500 points
  const few = creditOptions(240, {});
  assert.deepEqual(few.slice(0, 3).map((x) => [x.dollars, x.affordable, x.short]), [[1, true, 0], [2, true, 0], [5, false, 260]]);
});

test("gift cards bought and store credit used never earn points", () => {
  const order = {
    current_subtotal_price: "150.00",
    line_items: [{ price: "50.00", quantity: 1 }, { price: "50.00", quantity: 2, gift_card: true }],
  };
  assert.equal(earnableAmount(order), 50); // $100 of gift cards left out
  assert.equal(earnableAmount(order, 20), 30); // and $20 paid with store credit
  assert.equal(earnableAmount(order, 500), 0); // never below zero
  assert.equal(earnableAmount({ subtotal_price: "19.99", line_items: [] }), 19.99);
  assert.equal(earnableAmount(null), 0);
});

test("ISO weeks", () => {
  assert.equal(isoWeek(new Date("2026-12-07T12:00:00Z")), "2026-W50");
  assert.equal(isoWeek(new Date("2026-01-01T12:00:00Z")), "2026-W01");
  assert.equal(isoWeek(new Date("2027-01-01T12:00:00Z")), "2026-W53");
});

test("bid streak: once per week, resets on a missed week, pays at the goal", () => {
  const goal = 4;
  let s = { lastBidWeek: null, streakWeeks: 0 };
  const day = (d) => new Date(`2026-${d}T15:00:00Z`);
  s = updateStreak(s, day("11-16"), goal); assert.equal(s.streakWeeks, 1);
  s = updateStreak(s, day("11-18"), goal); assert.equal(s.streakWeeks, 1); // same week
  s = updateStreak(s, day("11-23"), goal); assert.equal(s.streakWeeks, 2);
  s = updateStreak(s, day("11-30"), goal); assert.equal(s.streakWeeks, 3);
  s = updateStreak(s, day("12-07"), goal); assert.equal(s.earned, true); assert.equal(s.streakWeeks, 0);
  s = updateStreak(s, day("12-21"), goal); assert.equal(s.streakWeeks, 1); // skipped a week: start over
  // across a year boundary (2026 has 53 weeks)
  let y = { lastBidWeek: "2026-W53", streakWeeks: 2 };
  y = updateStreak(y, new Date("2027-01-05T12:00:00Z"), goal); assert.equal(y.streakWeeks, 3);
});

import {
  newReferralCode, cleanReferralCode, referralFromOrder, referralDecision, cleanBirthday, birthdayDue,
  tierReached, earnPreview, REFERRAL_MIN_ORDER,
} from "../app/rewards-core.js";

test("new bonuses have sensible defaults and are cleaned", () => {
  const p = normalizeProgram({});
  assert.equal(p.signupBonus, 50);
  assert.equal(p.birthdayBonus, 100);
  assert.equal(p.referralBonus, 100);
  assert.equal(p.friendBonus, 100);
  assert.equal(normalizeProgram({ friendBonus: -9 }).friendBonus, 0);
});

test("referral codes: readable, cleaned, found on the order", () => {
  let i = 0;
  const code = newReferralCode(() => (i++ % 10) / 10);
  assert.match(code, /^[A-HJ-NP-Z2-9]{7}$/);
  assert.equal(cleanReferralCode(" ab12cd "), "AB12CD");
  assert.equal(cleanReferralCode("x"), null);
  assert.equal(cleanReferralCode("<script>"), null);
  assert.equal(referralFromOrder({ note_attributes: [{ name: "_hf_ref", value: "ab12cd" }] }), "AB12CD");
  assert.equal(referralFromOrder({ note_attributes: [{ name: "other", value: "ab12cd" }] }), null);
  assert.equal(referralFromOrder({}), null);
});

test("referrals pay only for real new friends", () => {
  const referrer = { customerId: "gid://shopify/Customer/1", email: "Pat@Example.com" };
  const base = { referrer, friendId: "2", friendEmail: "sam@example.com", amount: 40, friendOrderedBefore: false };
  assert.deepEqual(referralDecision(base), { ok: true });
  assert.equal(referralDecision({ ...base, referrer: null }).reason, "unknown code");
  assert.equal(referralDecision({ ...base, friendId: "gid://shopify/Customer/1" }).reason, "own link");
  assert.equal(referralDecision({ ...base, friendEmail: "pat@example.com " }).reason, "same email");
  assert.equal(referralDecision({ ...base, friendOrderedBefore: true }).reason, "not a new customer");
  assert.equal(referralDecision({ ...base, amount: REFERRAL_MIN_ORDER - 0.01 }).reason, "order too small");
  assert.equal(referralDecision({ ...base, amount: REFERRAL_MIN_ORDER }).ok, true);
});

test("birthdays: real dates only, paid in the birthday month after 30 days", () => {
  assert.equal(cleanBirthday(3, 9), "03-09");
  assert.equal(cleanBirthday(2, 29), "02-29");
  assert.equal(cleanBirthday(2, 30), null);
  assert.equal(cleanBirthday(13, 1), null);
  assert.equal(cleanBirthday("x", 1), null);
  const now = new Date("2026-12-15T12:00:00Z");
  assert.equal(birthdayDue({ birthday: "12-03", birthdaySetAt: "2026-10-01T00:00:00Z" }, now), true);
  assert.equal(birthdayDue({ birthday: "12-03", birthdaySetAt: "2026-12-01T00:00:00Z" }, now), false); // set too recently
  assert.equal(birthdayDue({ birthday: "11-03", birthdaySetAt: "2026-01-01T00:00:00Z" }, now), false); // not this month
  assert.equal(birthdayDue({ birthday: null, birthdaySetAt: null }, now), false);
});

test("tier reached and product page preview", () => {
  const tiers = [{ name: "Plankton", minPoints: 0 }, { name: "Starfish", minPoints: 1000, multiplier: 1.25 }, { name: "Shark", minPoints: 2000, multiplier: 1.5 }];
  assert.equal(tierReached(900, 1100, tiers).name, "Starfish");
  assert.equal(tierReached(900, 2500, tiers).name, "Shark");
  assert.equal(tierReached(1100, 1200, tiers), null);
  assert.equal(tierReached(1100, 900, tiers), null);
  assert.equal(earnPreview(49.99, { tiers }, 0), 49);
  assert.equal(earnPreview(49.99, { tiers }, 2000), 73); // Shark 1.5x
});

import { refundedAmount } from "../app/rewards-core.js";

test("refunds count whether paid back to the card or as store credit", () => {
  assert.equal(refundedAmount({ refund_line_items: [{ subtotal: "20.00" }, { subtotal: 5.5 }] }), 25.5);
  // typed-in amount (no items): use the money that moved, e.g. a store credit refund
  assert.equal(refundedAmount({ refund_line_items: [], transactions: [{ kind: "refund", status: "success", amount: "12.34", gateway: "shopify_store_credit" }] }), 12.34);
  assert.equal(refundedAmount({ transactions: [{ kind: "refund", status: "failure", amount: "9" }] }), 0);
  assert.equal(refundedAmount({}), 0);
});

import { spendCalculator } from "../app/rewards-core.js";

test("tiers go by money spent; old point-based tiers read as dollars", () => {
  const tiers = [{ name: "Plankton", minSpend: 0 }, { name: "Starfish", minSpend: 7500, multiplier: 1.25 }, { name: "Shark", minSpend: 15000, multiplier: 1.5 }];
  assert.equal(tierFor(7499.99, tiers).tier.name, "Plankton");
  assert.equal(tierFor(7500, tiers).tier.name, "Starfish");
  assert.equal(tierFor(7000, tiers).toNext, 500);
  assert.equal(tierFor(20000, tiers).next, null);
  assert.equal(normalizeTiers([{ name: "Old", minPoints: 0 }, { name: "Older", minPoints: 1000 }])[1].minSpend, 1000);
});

test("calculator: what a big spender has earned from orders", () => {
  const program = {
    pointsPerDollar: 1, pointsPerCredit: 100,
    tiers: [{ name: "Plankton", minSpend: 0 }, { name: "Starfish", minSpend: 7500, multiplier: 1.25 }, { name: "Shark", minSpend: 15000, multiplier: 1.5 }],
  };
  const at15k = spendCalculator(15000, program);
  assert.equal(at15k.points, 16875); // $7,500 at 1x + $7,500 at 1.25x
  assert.equal(at15k.value, 168.75);
  assert.equal(at15k.tier.name, "Shark");
  assert.equal(spendCalculator(20000, program).points, 16875 + 7500); // then 1.5x
  assert.equal(spendCalculator(0, program).points, 0);
});

import { shareKey } from "../app/rewards-core.js";

test("share points: 5 by default, at most once a day", () => {
  assert.equal(normalizeProgram({}).shareBonus, 5);
  const a = shareKey("gid://shopify/Customer/1", new Date("2026-12-15T09:00:00Z"));
  const b = shareKey("gid://shopify/Customer/1", new Date("2026-12-15T23:59:00Z"));
  const c = shareKey("gid://shopify/Customer/1", new Date("2026-12-16T00:01:00Z"));
  assert.equal(a, b); // same day: same key, so the second share pays nothing
  assert.notEqual(a, c); // next day: pays again
});

import { tierProgress, TIER_BONUS_KINDS } from "../app/rewards-core.js";

test("tier progress: money spent plus welcome/win/streak/birthday bonuses, never boosts, shares or referrals", () => {
  const program = { pointsPerDollar: 1, tiers: [{ name: "Plankton", minSpend: 0 }, { name: "Starfish", minSpend: 7500, multiplier: 1.25 }] };
  assert.deepEqual(TIER_BONUS_KINDS, ["signup", "win", "streak", "birthday"]);
  assert.equal(tierProgress(0, 50, program), 50); // welcome bonus only
  assert.equal(tierFor(tierProgress(0, 50, program), program.tiers).toNext, 7450); // "7,450 more points to Starfish"
  assert.equal(tierProgress(7400, 100, program), 7500);
  assert.equal(tierFor(tierProgress(7400, 100, program), program.tiers).tier.name, "Starfish");
  assert.equal(tierProgress(100, 50, { ...program, pointsPerDollar: 2 }), 125); // bonus counts at the base rate
});

import { normalizeEvent, activeEvent } from "../app/rewards-core.js";

test("double-points event: only orders placed during it earn extra", () => {
  const program = {
    pointsPerDollar: 1, tiers: [{ name: "Plankton", minSpend: 0 }, { name: "Starfish", minSpend: 7500, multiplier: 1.25 }],
    event: { name: "Black Friday", multiplier: 2, start: "2026-11-27T05:00:00Z", end: "2026-11-28T05:00:00Z" },
  };
  assert.equal(pointsForOrder(100, program, 0, "2026-11-27T12:00:00Z"), 200); // during: 2x
  assert.equal(pointsForOrder(100, program, 0, "2026-11-28T06:00:00Z"), 100); // after: normal
  assert.equal(pointsForOrder(100, program, 8000, "2026-11-27T12:00:00Z"), 250); // Starfish 1.25x on top
  assert.equal(pointsForOrder(100, program, 0), 100); // no time given: normal
  assert.equal(activeEvent(program, "2026-11-27T05:00:00Z").name, "Black Friday");
  assert.equal(normalizeEvent({ event: { multiplier: 2, start: "2026-11-28", end: "2026-11-27" } }), null); // end before start
  assert.equal(normalizeEvent({ event: { multiplier: 1, start: "2026-11-27", end: "2026-11-28" } }), null); // no extra
  assert.equal(normalizeEvent({ eventName: "X", eventMultiplier: 9, eventStart: "2026-01-01", eventEnd: "2026-01-02" }).multiplier, 5); // capped
});

import { tierIndex, auctionAccess, wholePoints } from "../app/rewards-core.js";

test("member auction perks: tier position, members-only, early access", () => {
  const tiers = [{ name: "Plankton", minSpend: 0 }, { name: "Starfish", minSpend: 7500 }, { name: "Shark", minSpend: 15000 }];
  assert.equal(tierIndex(0, tiers), 0);
  assert.equal(tierIndex(7500, tiers), 1);
  assert.equal(tierIndex(20000, tiers), 2);
  const a = { minTierRank: 2, earlyTierRank: 0, earlyHours: 0, startsAt: "2026-12-20T00:00:00Z", endsAt: "2026-12-21T00:00:00Z" };
  const during = "2026-12-20T12:00:00Z";
  assert.equal(auctionAccess(a, 2, during).ok, true); // Shark can bid
  assert.equal(auctionAccess(a, 1, during).reason, "members"); // Starfish can't
  assert.equal(auctionAccess(a, null, during).reason, "members"); // signed out can't
  const e = { minTierRank: 0, earlyTierRank: 2, earlyHours: 3, startsAt: "2026-12-20T00:00:00Z", endsAt: "2026-12-21T00:00:00Z" };
  const before = "2026-12-19T22:00:00Z"; // 2 hours before start
  assert.equal(auctionAccess(e, 2, before).early, true); // Shark bids early
  assert.equal(auctionAccess(e, 1, before).reason, "not-started"); // others wait
  assert.equal(auctionAccess(e, 2, "2026-12-19T20:00:00Z").reason, "early"); // too early even for Shark
  assert.equal(auctionAccess(e, 0, during).ok, true); // everyone once it starts
  assert.equal(auctionAccess(e, 2, "2026-12-21T00:00:01Z").reason, "ended");
  assert.equal(wholePoints(102.5), 103);
  assert.equal(wholePoints(100), 100);
});
