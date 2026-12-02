import assert from "node:assert/strict";
import { withChangeTracking, withCommitTracking } from "../app/db.server.js";
import { onDataChanged, liveCacheReset } from "../app/live-cache.server.js";

// Every write anywhere in the app must refresh the answers kept in memory for shoppers. These checks use a stand-in for
// the database client (the real one would need a database), and run the hooks exactly as Prisma does.

// A stand-in client: $extends hands back the config so the hooks can be called directly.
const fakeClient = { $extends: (config) => config };
const config = withChangeTracking(fakeClient);
const modelHook = config.query.$allModels.$allOperations;

liveCacheReset();
const heard = [];
onDataChanged((model) => heard.push(model));
const run = (model, operation) => modelHook({ model, operation, args: {}, query: async () => "result" });

// Writes are announced, with the table name.
for (const op of ["create", "createMany", "update", "updateMany", "upsert", "delete", "deleteMany"]) {
  heard.length = 0;
  assert.equal(await run("Auction", op), "result", "the write's own result is passed through");
  assert.deepEqual(heard, ["Auction"], op + " is announced");
}

// Reads are not (browsing must stay free).
for (const op of ["findMany", "findFirst", "findUnique", "count", "groupBy", "aggregate"]) {
  heard.length = 0;
  await run("Auction", op);
  assert.deepEqual(heard, [], op + " is not a change");
}

// Admin logins (Session) are not changes shoppers can see.
heard.length = 0;
await run("Session", "upsert");
assert.deepEqual(heard, []);

// A failed write is not announced (nothing changed), and the error still reaches the caller.
heard.length = 0;
await assert.rejects(config.query.$allModels.$allOperations({ model: "Bid", operation: "create", args: {}, query: async () => { throw new Error("rejected"); } }));
assert.deepEqual(heard, []);

// Raw SQL that changes data is announced too.
heard.length = 0;
await config.query.$executeRaw({ args: {}, query: async () => 1 });
await config.query.$executeRawUnsafe({ args: {}, query: async () => 1 });
assert.deepEqual(heard, [null, null]);

// A transaction is announced again when it commits (its writes were announced before they were visible).
heard.length = 0;
const order = [];
const client = withCommitTracking({
  marker: "kept",
  $transaction: async (fn) => {
    order.push("commit");
    return fn ? fn("tx") : "batch";
  },
});
assert.equal(client.marker, "kept", "everything else on the client is untouched");
const out = await client.$transaction(async (tx) => {
  order.push("inside");
  return tx + "-done";
});
assert.equal(out, "tx-done", "the transaction's result comes back unchanged");
assert.deepEqual(heard, [null], "announced once it finished");
await assert.rejects(withCommitTracking({ $transaction: async () => { throw new Error("rolled back"); } }).$transaction(async () => {}));
assert.deepEqual(heard, [null], "a failed transaction changed nothing");

liveCacheReset();
console.log("Change tracking: all checks passed");
process.exit(0);
