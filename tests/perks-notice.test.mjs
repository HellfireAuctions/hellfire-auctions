import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { membersOnlyParts, perksParts, perksText, pointsFreeParts } from "../app/perks-notice.js";

const tiers = [{ name: "Bronze" }, { name: "Silver" }, { name: "Gold" }], now = new Date("2027-01-05T12:00:00Z"), later = "2027-01-06T12:00:00Z";
const say = (auction, member, access, available) => perksText(perksParts({ auction: { minTierRank: 0, earlyHours: 0, startsAt: later, ...auction }, member, access, available, now }));

test("the English reads as it always has", () => {
  const me = { tiers, rank: 0, signedIn: true }, guest = { tiers, rank: 0, signedIn: false };
  assert.equal(say({ pointsOnly: true }, null), "This auction is bid in reward points.");
  assert.equal(say({}, null), null);
  assert.equal(say({ minTierRank: 1 }, me, { reason: "members" }), "Silver members and up only. You're Bronze right now.");
  assert.equal(say({ minTierRank: 2 }, guest, { reason: "members" }), "Gold members only. Sign in to bid.");
  assert.equal(say({ earlyHours: 1, earlyTierRank: 1 }, me, { early: true }), "Early access: you can bid now, 1 hour before everyone else.");
  assert.equal(say({ earlyHours: 24, earlyTierRank: 1 }, me, {}), "Silver members and up can bid 24 hours early.");
  assert.equal(say({ earlyHours: 2, earlyTierRank: 2 }, me, {}), "Gold members can bid 2 hours early.");
  assert.equal(say({ earlyHours: 2, earlyTierRank: 2, startsAt: "2027-01-01T00:00:00Z" }, me, {}), null);
  assert.equal(say({ pointsOnly: true }, me, {}, 12345), "Bid with reward points. You have 12,345 points free to bid.");
  assert.equal(say({ pointsOnly: true }, guest, {}), "Bid with reward points. Sign in to see yours.");
  assert.equal(perksText(membersOnlyParts({ auction: { minTierRank: 1 }, member: me })), "This auction is for Silver members and up. You're Bronze right now.");
  assert.equal(perksText(pointsFreeParts(-5)), "You have 0 points free to bid. Your maximum bid can't be more than that.");
});

test("every phrase is in the auction page's dictionary", () => {
  const panel = JSON.parse(fs.readFileSync(new URL("../i18n/surfaces.json", import.meta.url), "utf8")).panel;
  const src = fs.readFileSync(new URL("../app/perks-notice.js", import.meta.url), "utf8").replace(/^\/\/.*$/gm, "");
  const phrases = [...src.matchAll(/(?:\bt: (?:i >= top \? )?|(?<=top \? "[^"\n]+") : )"([^"\n]+)"/g)].map((m) => m[1]);
  assert.ok(phrases.length >= 15, String(phrases.length));
  for (const t of phrases) assert.ok(panel.includes(t), t);
});

test("the store page says it in the shopper's language", () => {
  const js = fs.readFileSync(new URL("../extensions/hellfire-auctions-storefront/assets/auction.js", import.meta.url), "utf8");
  const code = /window\.__hfP=function\(p\)\{.*?return Array\.isArray[^}]*\}/.exec(js)[0];
  const window = { __hfT: (s) => ({ "{x} members and up can bid {h} early.": "Los miembros {x} o superior pueden pujar {h} antes.", "{n} hours": "{n} horas" })[s] || s };
  new Function("window", code)(window);
  assert.equal(window.__hfP([{ t: "{x} members and up can bid {h} early.", v: { x: "Silver", h: { t: "{n} hours", v: { n: 24 } } } }]), "Los miembros Silver o superior pueden pujar 24 horas antes.");
  assert.equal(window.__hfP([]), ""); assert.equal(window.__hfP(undefined), "");
});
