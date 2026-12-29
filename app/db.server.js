import { PrismaClient } from "@prisma/client";
import { dataChanged } from "./live-cache.server.js";

// The production database is Neon: NEON_DATABASE_URL must be set on the server. DATABASE_URL is only a fallback for local
// development (the old Render database was retired in October 2026; see DATABASE.md).
const useNeon = Boolean(process.env.NEON_DATABASE_URL);
// Prisma's default pool is tiny on a small server (a handful of connections), so a rush of simultaneous shoppers queues behind it.
// Unless the address already sets a limit, allow a roomier pool.
export function withPool(url, limit = 15) {
  if (!url || /[?&]connection_limit=/.test(url)) return url;
  return url + (url.includes("?") ? "&" : "?") + "connection_limit=" + limit + "&pool_timeout=20";
}
const datasourceUrl = withPool(useNeon ? process.env.NEON_DATABASE_URL : process.env.DATABASE_URL);

// Every write tells live-cache.server.js that data changed, so answers kept in memory for shoppers are refreshed on the
// next request and never shown out of date. Session writes (admin logins) are ignored: shoppers never see them.
// Rewards tables are not shown in any remembered storefront answer, so points changing on every order must not
// refresh the auction memory (that would wake the database again for nothing).
export const QUIET_MODELS = new Set(["Session", "RewardsProgram", "RewardsMember", "RewardsLedger", "RewardsWheel", "RewardsSpin", "RewardsBuyStreak", "RewardsBuyDay", "LiveCartBook"]);
const WRITE_OPERATIONS = new Set(["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany"]);

export function withChangeTracking(client) {
  return client.$extends({
    name: "hellfire-change-tracking",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const result = await query(args);
          if (!QUIET_MODELS.has(model) && WRITE_OPERATIONS.has(operation)) dataChanged(model);
          return result;
        },
      },
      async $executeRaw({ args, query }) {
        const result = await query(args);
        dataChanged(null);
        return result;
      },
      async $executeRawUnsafe({ args, query }) {
        const result = await query(args);
        dataChanged(null);
        return result;
      },
    },
  });
}

// Writes inside a transaction only become visible when it commits, so memory is refreshed again the moment any
// transaction finishes (a bid is a transaction: the bidder's own refresh must show their new bid).
export function withCommitTracking(client) {
  return new Proxy(client, {
    get(target, prop) {
      const value = Reflect.get(target, prop);
      if (prop !== "$transaction" || typeof value !== "function") return value;
      return (...args) => {
        // prisma.$transaction(fn, { hfQuiet: true }): a transaction that only touches quiet tables (rewards).
        const opts = args[1];
        const quiet = opts && typeof opts === "object" && opts.hfQuiet === true;
        if (quiet) {
          const { hfQuiet, ...rest } = opts;
          void hfQuiet;
          args = [args[0], ...(Object.keys(rest).length ? [rest] : [])];
        }
        return Promise.resolve(value.apply(target, args)).then((result) => {
          if (!quiet) dataChanged(null);
          return result;
        });
      };
    },
  });
}

function create() {
  return withCommitTracking(withChangeTracking(new PrismaClient({ datasourceUrl })));
}

if (process.env.NODE_ENV !== "production") {
  if (!global.prismaGlobal) global.prismaGlobal = create();
}

const prisma = global.prismaGlobal ?? create();

if (!globalThis.__HELLFIRE_DB_LOGGED__) {
  globalThis.__HELLFIRE_DB_LOGGED__ = true;
  if (useNeon) console.log("[db] using Neon database");
  else console.error("[db] WARNING: NEON_DATABASE_URL is not set, so the app is using DATABASE_URL. In production this must be Neon.");
}

export default prisma;
