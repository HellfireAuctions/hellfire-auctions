import assert from "node:assert/strict";
import { cached, dataChanged, onDataChanged, currentGeneration, liveCacheReset } from "../app/live-cache.server.js";

// Answers kept in memory until the data changes: shoppers browsing must never wake the database, and must never see
// an answer older than the last change.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let reads = 0;
const read = (value) => async () => {
  reads += 1;
  return value;
};

// 1. Repeated requests share one read until something changes.
liveCacheReset();
reads = 0;
assert.equal(await cached("k", read("a")), "a");
assert.equal(await cached("k", read("b")), "a");
assert.equal(await cached("k", read("c")), "a");
assert.equal(reads, 1, "100 refreshes between changes cost one read");

// 2. Any change makes the next request read fresh data.
dataChanged("Auction");
assert.equal(await cached("k", read("fresh")), "fresh");
assert.equal(reads, 2);

// 3. Requests arriving at the same moment share one read.
liveCacheReset();
reads = 0;
const slow = async () => {
  reads += 1;
  await wait(30);
  return "x";
};
const results = await Promise.all([cached("s", slow), cached("s", slow), cached("s", slow)]);
assert.deepEqual(results, ["x", "x", "x"]);
assert.equal(reads, 1, "a burst of shoppers costs one read");

// 4. A read that was running when the data changed is never reused (it may hold the old data).
liveCacheReset();
reads = 0;
const during = cached("r", async () => {
  reads += 1;
  await wait(30);
  return "old";
});
dataChanged("Bid"); // a bid lands while the read is in flight
assert.equal(await during, "old", "the caller that started it still gets its answer");
assert.equal(await cached("r", read("new")), "new", "but the next caller reads again");

// 5. Failures are never kept.
liveCacheReset();
await assert.rejects(cached("f", async () => {
  throw new Error("database asleep");
}));
assert.equal(await cached("f", read("ok")), "ok", "the next request tries again");

// 6. Maximum age: even without a change, an answer is refreshed after maxAgeMs.
liveCacheReset();
reads = 0;
assert.equal(await cached("m", read(1), { maxAgeMs: 20 }), 1);
await wait(35);
assert.equal(await cached("m", read(2), { maxAgeMs: 20 }), 2);
assert.equal(reads, 2);

// 7. maxAgeMs can depend on the answer (an empty answer kept only briefly).
liveCacheReset();
reads = 0;
const pick = (v) => (v.length ? 10_000 : 20);
assert.deepEqual(await cached("e", read([]), { maxAgeMs: pick }), []);
await wait(35);
assert.deepEqual(await cached("e", read(["found"]), { maxAgeMs: pick }), ["found"], "an empty answer was retried");
await wait(35);
assert.deepEqual(await cached("e", read(["other"]), { maxAgeMs: pick }), ["found"], "a real answer is kept");

// 8. Writes inside a transaction show up only on commit: the change is announced again shortly after.
liveCacheReset();
const before = currentGeneration();
dataChanged("Auction");
assert.equal(currentGeneration(), before + 1);
await wait(1700);
assert.ok(currentGeneration() >= before + 2, "announced again after about 1.5 seconds");

// 9. Listeners hear which table changed.
liveCacheReset();
const heard = [];
const off = onDataChanged((model) => heard.push(model));
dataChanged("ActionClaim");
assert.equal(heard[0], "ActionClaim");
off();
dataChanged("Auction");
assert.equal(heard.length, 1, "unsubscribed listeners hear nothing");

liveCacheReset();
console.log("Live cache: all checks passed");
process.exit(0); // the delayed re-announcements would otherwise keep the test alive for 8 seconds
