import { storeIsGone } from "../auction-worker.server";
import { unauthenticated } from "../shopify.server";
import { proxyAuth } from "../proxy-auth.server";
import prisma from "../db.server";
import { cached } from "../live-cache.server";
import { getShopPlan, HOT_BID_THRESHOLD } from "../plans.server";
import { shopCurrency } from "../currency.server";
import { olderEndedEntry, orderForCards, OLDER_ENDED_DAYS } from "../cards-older";
import { splitForCards, DAY_MS, ENDED_WINDOW_MS } from "../cards-split";

// Read-only data for the product-card badges: one request per page returns every
// auction the storefront might show, keyed by product handle (themes link cards by handle).
//
// Every storefront page asks this every 10 seconds, so it must not touch the database between changes:
// everything below is read once and kept in memory until a write happens (see live-cache.server.js).
const HANDLE_CACHE_MS = 60 * 60_000; // product handles almost never change; new products are looked up straight away
const handleCache = new Map(); // shop -> { at, map: Map(productGid -> handle) }

const CARD_SELECT = { id: true, productId: true, startingBid: true, currentBid: true, reservePrice: true, isTest: true, bidCount: true, startsAt: true, endsAt: true, createdAt: true, pointsOnly: true };

function auctionState(auction, now) {
  if (now < auction.startsAt) return "UPCOMING";
  if (now >= auction.endsAt) return "ENDED";
  return "LIVE";
}

// Every auction a card could show: running, upcoming, and ended within OLDER_ENDED_DAYS. Running and upcoming ones
// (latest end dates) come first, so they are never cut off.
function cardAuctions(shop) {
  return cached("cards-all:" + shop, () =>
    prisma.auction.findMany({
      where: { shop, endsAt: { gt: new Date(Date.now() - OLDER_ENDED_DAYS * DAY_MS) } },
      select: CARD_SELECT,
      orderBy: { endsAt: "desc" },
      take: 5000,
    }),
  );
}

// Watchers, bidders and who leads each card's auction, read once for every running or recently ended auction.
// bidsByAuction: auctionId -> bidder ids, best bid first (same order the bidding uses: highest maximum, then earliest).
function cardSocial(shop, all) {
  return cached("cards-social:" + shop, async () => {
    const since = Date.now() - ENDED_WINDOW_MS;
    const ids = all.filter((a) => a.endsAt.getTime() > since).map((a) => a.id);
    const watchers = new Map();
    const bidders = new Map();
    const bidsByAuction = new Map();
    if (!ids.length) return { watchers, bidders, bidsByAuction };
    const [watchRows, bidRows] = await Promise.all([
      prisma.watch.groupBy({ by: ["auctionId"], where: { auctionId: { in: ids } }, _count: { _all: true } }),
      prisma.bid.findMany({
        where: { auctionId: { in: ids } },
        orderBy: [{ maxBid: "desc" }, { createdAt: "asc" }],
        select: { auctionId: true, bidderId: true },
      }),
    ]);
    for (const r of watchRows) watchers.set(r.auctionId, r._count._all);
    for (const b of bidRows) {
      if (!bidsByAuction.has(b.auctionId)) bidsByAuction.set(b.auctionId, []);
      bidsByAuction.get(b.auctionId).push(b.bidderId);
    }
    for (const [id, list] of bidsByAuction) bidders.set(id, list.length);
    return { watchers, bidders, bidsByAuction };
  });
}

// product id -> handle. Looking handles up reads the store's login from the database, so every answer is remembered,
// including "this product no longer exists" (otherwise an auction whose product was deleted would cause a lookup on
// every page view) and a failed lookup (retried after a minute, not on every request).
const HANDLE_RETRY_MS = 60_000;
async function handlesFor(shop, productIds) {
  const hit = handleCache.get(shop);
  const fresh = hit && Date.now() - hit.at < HANDLE_CACHE_MS;
  const map = fresh ? hit.map : new Map();
  const at = fresh ? hit.at : Date.now();
  const missing = [...new Set(productIds)].filter((id) => !map.has(id));

  if (missing.length && !(hit?.failedAt && Date.now() - hit.failedAt < HANDLE_RETRY_MS)) {
    try {
      const { admin } = await unauthenticated.admin(shop);
      for (let i = 0; i < missing.length; i += 100) {
        const response = await admin.graphql(
          `#graphql
            query AuctionCardHandles($ids: [ID!]!) {
              nodes(ids: $ids) {
                ... on Product { id handle }
              }
            }
          `,
          { variables: { ids: missing.slice(i, i + 100) } },
        );
        const json = await response.json();
        if (json?.errors) throw new Error("handle lookup returned errors: " + JSON.stringify(json.errors).slice(0, 200));
        for (const node of json?.data?.nodes || []) {
          if (node?.id && node?.handle) map.set(node.id, node.handle);
        }
      }
      for (const id of missing) if (!map.has(id)) map.set(id, null); // gone from the store: don't ask again
    } catch (error) {
      handleCache.set(shop, { at, map, failedAt: Date.now() });
      throw error;
    }
  }

  handleCache.set(shop, { at, map, failedAt: hit?.failedAt && Date.now() - hit.failedAt < HANDLE_RETRY_MS ? hit.failedAt : 0 });
  return new Map([...map].filter(([, handle]) => handle));
}

export const loader = async ({ request }) => {
  const { session } = await proxyAuth(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");

  if (!shop) {
    return Response.json({ error: "Missing shop." }, { status: 400 });
  }

  const now = new Date();
  // Which group each auction is in depends on the time, so the split is worked out here on every request, from memory.
  const all = await cardAuctions(shop);
  const { active, endedRecent, older } = splitForCards(all, now);
  const auctions = orderForCards(active, endedRecent);

  let handles = new Map();
  try {
    handles = await handlesFor(shop, [...auctions, ...older].map((a) => a.productId));
  } catch (error) {
    if (!storeIsGone(error)) console.error("[auction-cards] handle lookup failed:", error?.message || error);
  }

  const plan = await cached("plan:" + shop, () => getShopPlan(shop));

  // Social proof: how many people are watching / bidding (counts only, never who).
  let social = { watchers: new Map(), bidders: new Map(), bidsByAuction: new Map() };
  if (auctions.length) {
    try {
      social = await cardSocial(shop, all);
    } catch (error) {
      console.error("[auction-cards] social counts failed:", error?.message || error);
    }
  }

  const customerId = url.searchParams.get("logged_in_customer_id");
  const myStatus = new Map();
  if (customerId) {
    for (const a of auctions) {
      const list = social.bidsByAuction.get(a.id);
      if (!list || !list.includes(customerId)) continue;
      myStatus.set(a.id, list[0] === customerId ? "WINNING" : "OUTBID");
    }
  }

  const payload = auctions
    .filter((a) => handles.has(a.productId))
    .map((a) => ({
      handle: handles.get(a.productId),
      hasBids: a.bidCount > 0,
      amount: Number(a.bidCount > 0 ? a.currentBid : a.startingBid),
      pointsOnly: Boolean(a.pointsOnly),
      bidCount: a.bidCount,
      startsAt: a.startsAt,
      endsAt: a.endsAt,
      status: auctionState(a, now),
      hot: plan.hotBadge && a.bidCount >= HOT_BID_THRESHOLD,
      myStatus: myStatus.get(a.id) || null,
      hasReserve: a.reservePrice != null,
      watchers: social.watchers.get(a.id) || 0,
      bidders: social.bidders.get(a.id) || 0,
      isTest: Boolean(a.isTest),
      reserveMet: a.reservePrice == null ? null : Number(a.currentBid) >= Number(a.reservePrice),
    }));

  // Older ones come first, so a product that was relisted (a newer auction) is still treated by its newest auction.
  const olderPayload = older.filter((a) => handles.has(a.productId)).map((a) => olderEndedEntry(handles.get(a.productId), a));

  return Response.json(
    { now: now.toISOString(), currency: await shopCurrency(shop), branding: plan.branding, auctions: [...olderPayload, ...payload] },
    { headers: { "Cache-Control": "no-store" } },
  );
};
