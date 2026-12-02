import assert from "node:assert/strict";
import { splitForCards, DAY_MS, ENDED_WINDOW_MS, ACTIVE_MAX, ENDED_RECENT_MAX } from "../app/cards-split.js";
import { OLDER_ENDED_DAYS, OLDER_ENDED_MAX } from "../app/cards-older.js";

// The product-card badges now read every auction once and split them in memory. The split must give EXACTLY what the
// three database queries used to give, for any moment in time, so shoppers see the same badges as before.

// The old queries, written out in plain JavaScript (same filters, orders and limits as the old Prisma calls).
function oldQueries(rows, now) {
  const t = now.getTime();
  const byCreatedDesc = (a, b) => b.createdAt - a.createdAt;
  const byEndsDesc = (a, b) => b.endsAt - a.endsAt;
  const active = rows.filter((a) => a.endsAt > t).sort(byCreatedDesc).slice(0, 250);
  const endedRecent = rows.filter((a) => a.endsAt > t - 3 * DAY_MS && a.endsAt <= t).sort(byEndsDesc).slice(0, 100);
  const older = rows
    .filter((a) => a.endsAt > t - OLDER_ENDED_DAYS * DAY_MS && a.endsAt <= t - 3 * DAY_MS)
    .sort(byEndsDesc)
    .slice(0, OLDER_ENDED_MAX);
  return { active: active.map((a) => a.id), endedRecent: endedRecent.map((a) => a.id), older: older.map((a) => a.productId) };
}

assert.equal(ENDED_WINDOW_MS, 3 * DAY_MS);
assert.equal(ACTIVE_MAX, 250);
assert.equal(ENDED_RECENT_MAX, 100);

// Random stores: a few auctions, and big ones that hit every limit.
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const NOW = Date.UTC(2026, 11, 1, 12, 0, 0);
for (const size of [0, 1, 7, 60, 400, 1200]) {
  const rows = [];
  for (let i = 0; i < size; i += 1) {
    const ends = NOW + Math.round((rand() * 200 - 120) * DAY_MS); // from 120 days ago to 80 days ahead
    const created = ends - Math.round(rand() * 14 * DAY_MS) - DAY_MS;
    rows.push({ id: "a" + i, productId: "gid://shopify/Product/" + i, createdAt: created, endsAt: ends, startsAt: created + 1000 });
  }
  // What the server keeps in memory: Date objects, as Prisma returns them, latest ending first.
  const mem = rows
    .map((r) => ({ ...r, createdAt: new Date(r.createdAt), endsAt: new Date(r.endsAt), startsAt: new Date(r.startsAt) }))
    .sort((a, b) => b.endsAt - a.endsAt);
  // The same memory must stay right as the clock moves on (hours later, days later), with no new read.
  for (const offset of [0, 1000, 3600_000, 2.5 * DAY_MS, 3 * DAY_MS, 3 * DAY_MS + 1, 10 * DAY_MS]) {
    const now = new Date(NOW + offset);
    const got = splitForCards(mem, now);
    const want = oldQueries(rows, now);
    assert.deepEqual(got.active.map((a) => a.id), want.active, `active, ${size} auctions, +${offset}ms`);
    assert.deepEqual(got.endedRecent.map((a) => a.id), want.endedRecent, `ended recently, ${size} auctions, +${offset}ms`);
    assert.deepEqual(got.older.map((a) => a.productId), want.older, `older, ${size} auctions, +${offset}ms`);
  }
}

// An auction ending right now moves from "running" to "ended" on the next request, with no database read.
const endsSoon = { id: "x", productId: "p", createdAt: new Date(NOW - DAY_MS), startsAt: new Date(NOW - DAY_MS), endsAt: new Date(NOW + 1000) };
assert.equal(splitForCards([endsSoon], new Date(NOW)).active.length, 1);
assert.equal(splitForCards([endsSoon], new Date(NOW + 1000)).endedRecent.length, 1, "at its end time it is ended");

// The kept list is never changed by a request (every shopper shares it).
const shared = [endsSoon];
const frozen = JSON.stringify(shared);
splitForCards(shared, new Date(NOW));
assert.equal(JSON.stringify(shared), frozen);

console.log("Card split: all checks passed");
