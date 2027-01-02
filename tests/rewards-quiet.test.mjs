// The rewards button must not wake the database while nothing changed. Run: node tests/rewards-quiet.test.mjs
import assert from "node:assert";
process.env.DATABASE_URL ||= "postgresql://nobody@127.0.0.1:1/none";
const { viewGoodUntil } = await import("../app/rewards.server.js");

const now = Date.parse("2027-01-02T03:00:00Z");
const H = 3600_000;
const iso = (t) => new Date(t).toISOString();
assert.equal(viewGoodUntil({ enabled: false }, now), now + 6 * H, "rewards off: hours");
assert.equal(viewGoodUntil({ held: 0, event: null }, now), now + 6 * H, "nothing on a clock: hours");
assert.equal(viewGoodUntil({ held: 200 }, now), now + H / 6, "points held by an auction: 10 minutes");
assert.equal(viewGoodUntil({ held: 0 }, now, true), now + H / 6, "something could not be read: 10 minutes");
assert.equal(viewGoodUntil({ event: { start: iso(now + H), end: iso(now + 30 * H) } }, now), now + H, "an event starts on time");
assert.equal(viewGoodUntil({ event: { start: iso(now - H), end: iso(now + 2 * H) } }, now), now + 2 * H, "an event stops on time");
assert.equal(viewGoodUntil({ event: { start: iso(now + 48 * H), end: iso(now + 72 * H) } }, now), now + 6 * H, "a later event changes nothing yet");
console.log("Rewards quiet: all checks passed");
process.exit(0);
