// Confirms the real Prisma client accepts the change-tracking hook. Uses an address nothing listens on, so no
// database is ever touched: every query is expected to fail with a connection error, not a hook error.
import { PrismaClient } from "@prisma/client";
import { withChangeTracking, withCommitTracking } from "../app/db.server.js";
import { onDataChanged } from "../app/live-cache.server.js";

const heard = [];
onDataChanged((m) => heard.push(m));
const client = withCommitTracking(withChangeTracking(new PrismaClient({ datasourceUrl: "postgresql://x:y@127.0.0.1:1/none?connect_timeout=2" })));

const err = async (p) => {
  try {
    await p;
    return "no error";
  } catch (e) {
    return String(e?.message || e).split("\n").find((l) => l.trim()) || "error";
  }
};
console.log("read  ->", await err(client.auction.findMany({ take: 1 })));
console.log("write ->", await err(client.auction.updateMany({ where: { id: "none" }, data: { title: "x" } })));
console.log("tx    ->", await err(client.$transaction(async (tx) => tx.auction.count())));
console.log("models present:", typeof client.auction?.findMany, typeof client.session?.findUnique, typeof client.$queryRaw);
console.log("heard:", JSON.stringify(heard), "(expected [] : failed writes and failed transactions change nothing)");
process.exit(0);
