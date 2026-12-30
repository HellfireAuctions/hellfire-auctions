import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { emailBudget, emailWanted, leanEmails } from "../app/email-rules.js";
import { translateText } from "../app/email-i18n.server.js";

const own = "onlyultrafrags.myshopify.com", other = "someone.myshopify.com", H = (day, month) => ({ get: (k) => ({ "x-resend-daily-quota": day, "x-resend-monthly-quota": month })[k] ?? null });

test("the owner's own stores keep every email, other stores get what they need", () => {
  assert.equal(leanEmails(own, {}), false); assert.equal(leanEmails("777518-34.myshopify.com", {}), false); assert.equal(leanEmails(other, {}), true);
  for (const t of ["RESERVE_NOT_MET", "MERCHANT_TEST_ENDED", "MERCHANT_AUTO_OFFER", "MERCHANT_SETTLE_FAIL_FIRST", "PAY_REMINDER_D1", "REWARDS_TIER"]) { assert.equal(emailWanted(other, t, {}), false, t); assert.equal(emailWanted(own, t, {}), true, t); }
  for (const t of ["WINNER", "OUTBID", "MERCHANT_UNPAID", "EMBED_OFF"]) assert.equal(emailWanted(other, t, {}), true, t);
  // promised on the App Store page until it is updated
  for (const t of ["LOST", "MERCHANT_ENDED"]) { assert.equal(emailWanted(other, t, {}), true); assert.equal(emailWanted(other, t, { EMAIL_LISTING_UPDATED: "1" }), false); }
});

test("optional emails leave room for the ones that matter", () => {
  const now = Date.parse("2027-01-05T12:00:00Z"), b = emailBudget({});
  assert.equal(b.room(other, now), true);
  b.sent(H("59", "300"), null, now); assert.equal(b.room(other, now), true);
  b.sent(H("60", "301"), null, now); assert.equal(b.room(other, now), false); assert.equal(b.room(own, now), false);
  assert.equal(b.room(other, now + 864e5), true, "a new day");
  b.sent(H("3", "2400"), null, now + 864e5); assert.equal(b.room(other, now + 864e5), false, "80% of the month");
  assert.equal(b.room(other, Date.parse("2027-02-01T01:00:00Z")), true);
});

test("one store can't use it all, and a paid plan has no daily limit", () => {
  const now = Date.parse("2027-01-05T12:00:00Z"), b = emailBudget({ EMAIL_MONTHLY_LIMIT: "50000" });
  for (let i = 0; i < 25; i++) b.sent(H(String(i), String(i)), other, now);
  assert.equal(b.room(other, now), false); assert.equal(b.room("else.myshopify.com", now), true); assert.equal(b.room(own, now), true);
  b.sent(H(null, "900"), null, now); for (let i = 0; i < 200; i++) b.sent(H(null, String(900 + i)), null, now);
  assert.equal(b.room("else.myshopify.com", now), true);
  const quiet = emailBudget({}); for (let i = 0; i < 60; i++) quiet.sent(null, null, now); assert.equal(quiet.room(other, now), false, "counts by itself when Resend doesn't say");
});

test("every optional email is marked, and the important ones never are", () => {
  const s = fs.readFileSync(new URL("../app/notifications.server.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const calls = s.split(/await sendEmail\(\{/).slice(1).map((c) => c.slice(0, 260)), find = (t) => calls.filter((c) => c.includes(t));
  for (const t of ["You've been outbid", "1 hour left:", "Now live:", "Auction ended: ${title}`,\n        heading", "Sold: "]) { assert.ok(find(t).length, t); for (const c of find(t)) assert.match(c, /optional:/, t); }
  for (const t of ["You won the auction", "Unpaid winner", "Your purchase is waiting", "You won the giveaway", "You earned a free spin", "Customer data request"]) { assert.ok(find(t).length, t); for (const c of find(t)) assert.doesNotMatch(c, /optional:/, t); }
});

test("the words Shopify sends are in the winner's language", () => {
  const w = fs.readFileSync(new URL("../app/auction-worker.server.js", import.meta.url), "utf8");
  for (const t of ["Use the secure checkout link below to buy it. Please pay within 4 days.", "Use the secure checkout link below to complete your purchase. Please pay within 4 days. At checkout you can choose from all of the shipping options the store offers."]) { assert.ok(w.includes(t)); assert.notEqual(translateText(t, "es"), t); }
  for (const t of ['Congratulations! You won "Hat" with a winning bid of $5.00.', 'You won the auction at Shop!', 'A second chance to buy "Hat" at Shop', `The original winner didn't complete the purchase, so "Hat" is now offered to you at $5.00.`]) assert.notEqual(translateText(t, "de"), t, t);
});
