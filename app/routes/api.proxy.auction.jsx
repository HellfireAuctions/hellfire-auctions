import { proxyAuth } from "../proxy-auth.server";
import prisma from "../db.server";
import { memo, memoDelete } from "../memo.server";
import { cached } from "../live-cache.server";
import { shopCurrency } from "../currency.server";
import { notifyOutbid } from "../notifications.server";
import { onBid, auctionMember, pointsHeld, forgetViews } from "../rewards.server";
import { auctionAccess, wholePoints } from "../rewards-core";

const hasPerks = (a) => Boolean(a && (a.pointsOnly || a.minTierRank > 0 || a.earlyHours > 0));

// What the shopper is told about member perks on this auction (members-only, early access, bid in points).
function perksNotice(auction, member, access, available) {
  if (!member) return auction.pointsOnly ? "This auction is bid in reward points." : null;
  const names = member.tiers.map((t) => t.name);
  const top = names.length - 1;
  const tierLabel = (i) => (i >= top ? `${names[top]} members` : `${names[i]} members and up`);
  const parts = [];
  if (auction.minTierRank > 0) {
    let s = `${tierLabel(auction.minTierRank)} only.`;
    if (access?.reason === "members") s += member.signedIn ? ` You're ${names[member.rank] || names[0]} right now.` : " Sign in to bid.";
    parts.push(s);
  }
  if (auction.earlyHours > 0 && access?.reason !== "ended" && new Date() < new Date(auction.startsAt)) {
    const h = auction.earlyHours;
    parts.push(access?.early
      ? `Early access: you can bid now, ${h} hour${h === 1 ? "" : "s"} before everyone else.`
      : `${tierLabel(Math.max(1, auction.earlyTierRank))} can bid ${h} hour${h === 1 ? "" : "s"} early.`);
  }
  if (auction.pointsOnly) {
    parts.push(member.signedIn
      ? `Bid with reward points. You have ${Math.max(0, available).toLocaleString("en-US")} points free to bid.`
      : "Bid with reward points. Sign in to see yours.");
  }
  return parts.length ? parts.join(" ") : null;
}
import { getShopPlan } from "../plans.server";
import { getShopSettings } from "../settings.server";
import { checkBidder } from "../bidder-rules.server";
import { buyNowOffer } from "../buy-now";
import { publish } from "../live-hub.server";
import { liveStreamUrl, liveHasRoom } from "../live-stream.server";
import {
  MAX_ALLOWED_BID,
  bidIncrement,
  nextMinimumBid,
  resolveProxyBids,
} from "../bidding.server";

// Kept in memory until anything in the database changes (a bid, an edit, the auction ending: see live-cache.server.js),
// so viewers refreshing the panel never wake the database between bids, however many there are.
async function getAuctionCached(shop, productId) {
  return cached("auction:" + shop + "|" + productId, async () => {
    const auction = await prisma.auction.findFirst({
      where: { shop, productId },
      orderBy: { createdAt: "desc" },
      include: {
        bids: {
          orderBy: [{ maxBid: "desc" }, { createdAt: "asc" }],
          take: 10,
          select: { amount: true, maxBid: true, bidderId: true, createdAt: true },
        },
        events: {
          orderBy: { createdAt: "desc" },
          take: 25,
          select: { bidderId: true, amount: true, createdAt: true },
        },
      },
    });
    // The watcher count is shared by every shopper, so it is counted once a second here, not once per refresh.
    if (auction) auction.watchers = await prisma.watch.count({ where: { auctionId: auction.id } }).catch(() => 0);
    return auction;
  });
}

// The store's plan changes rarely; it is kept in memory until the data changes.
async function planCached(shop) {
  return cached("plan:" + shop, () => getShopPlan(shop));
}

// This shopper's own maximum bid and whether they watch the auction, kept until the data changes.
async function myPanelState(auctionId, customerId) {
  return cached("panel-me:" + auctionId + "|" + customerId, async () => {
    const [myBid, watch] = await Promise.all([
      prisma.bid.findFirst({ where: { auctionId, bidderId: customerId }, select: { maxBid: true } }),
      prisma.watch.findUnique({ where: { auctionId_customerId: { auctionId, customerId } } }),
    ]);
    return { myBid, watching: Boolean(watch) };
  });
}

// Bid spam protection: one bid per customer per second.
const lastBidAt = new Map();
const BID_COOLDOWN_MS = 1000;

function normalizeProductId(value) {
  if (!value) return null;
  return value.startsWith("gid://") ? value : `gid://shopify/Product/${value}`;
}

function auctionState(auction) {
  const now = new Date();
  if (now < auction.startsAt) return "UPCOMING";
  if (now >= auction.endsAt) return "ENDED";
  return "LIVE";
}

function maskedBidder(customerId) {
  const value = String(customerId || "");
  if (!value) return "Bidder";
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return "Bidder #" + String(hash % 10000).padStart(4, "0");
}

export const loader = async ({ request }) => {
  const { session } = await proxyAuth(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");
  const productId = normalizeProductId(url.searchParams.get("product_id"));

  if (!shop || !productId) {
    return Response.json({ error: "Missing shop or product." }, { status: 400 });
  }

  const auction = await getAuctionCached(shop, productId);

  const publicBids = auction?.bids || [];
  const loggedInCustomerId = url.searchParams.get("logged_in_customer_id") || null;
  const mine = loggedInCustomerId && auction ? await myPanelState(auction.id, loggedInCustomerId) : null;
  const myBid = mine?.myBid || null;
  const highestBid = publicBids[0] || null;
  let myStatus = null;
  if (auction && myBid && loggedInCustomerId) {
    const iLead = highestBid?.bidderId === loggedInCustomerId;
    const ended = new Date() >= auction.endsAt;
    const reserveOk = auction.reservePrice == null || Number(auction.currentBid) >= Number(auction.reservePrice);
    myStatus = ended ? (iLead ? (reserveOk ? "WON" : "RESERVE_NOT_MET") : "LOST") : iLead ? "WINNING" : "OUTBID";
  }
  const hasReserve = auction?.reservePrice != null;

  // Member perks: members-only, early access, bid in points (looked up only for auctions that use them).
  let perkMember = null, access = null, notice = null, freePoints = 0;
  if (hasPerks(auction)) {
    perkMember = await memo("perk:" + shop + "|" + (loggedInCustomerId || "-"), 15_000, () => auctionMember(shop, loggedInCustomerId)).catch(() => null);
    access = perkMember ? auctionAccess(auction, perkMember.rank) : null;
    if (auction.pointsOnly && perkMember?.signedIn) {
      freePoints = perkMember.points - (await pointsHeld(shop, loggedInCustomerId, auction.id).catch(() => 0));
    }
    notice = perksNotice(auction, perkMember, access, freePoints);
  }
  const shownState = auction ? (access?.early ? "LIVE" : auctionState(auction)) : null;
  const ceilIf = (v) => (auction?.pointsOnly ? wholePoints(v) : v);


  const watchPlan = shop ? await planCached(shop) : null;
  const watching = Boolean(mine?.watching);

  const watcherCount = auction?.watchers ?? 0;
  const offer = auction
    ? buyNowOffer({
        buyNowPrice: auction.buyNowPrice,
        reservePrice: auction.reservePrice,
        startingBid: auction.startingBid,
        bidCount: Math.max(Number(auction.bidCount || 0), publicBids.length),
        startsAt: auction.startsAt,
        endsAt: auction.endsAt,
        now: new Date(),
      })
    : { available: false };
  return Response.json({
    now: new Date().toISOString(),
    currency: await shopCurrency(shop),
    loggedInCustomerId,
    auction: auction
      ? {
          id: auction.id,
          title: auction.title,
          startingBid: auction.startingBid,
          currentBid: auction.currentBid,
          bidCount: auction.bidCount,
          minimumBid: ceilIf(nextMinimumBid({
            startingBid: auction.startingBid,
            currentBid: auction.currentBid,
            hasBids: publicBids.length > 0,
          })),
          pointsOnly: Boolean(auction.pointsOnly),
          notice,
          membersOnly: access?.reason === "members",
          myMaximumBid: myBid ? Number(myBid.maxBid) : null,
          myStatus,
          highestBidder: highestBid ? maskedBidder(highestBid.bidderId) : null,
          // The reserve amount itself is never sent to the storefront.
          hasReserve,
          reserveMet: hasReserve
            ? Number(auction.currentBid || 0) >= Number(auction.reservePrice)
            : null,
          startsAt: auction.startsAt,
          endsAt: auction.endsAt,
          status: shownState,
          autoExtend: Boolean(auction.autoExtend) && Boolean(watchPlan?.autoExtend),
          isTest: Boolean(auction.isTest),
          buyNowPrice: offer.available && !auction.pointsOnly ? offer.price : null,
          // The address (with a signed pass) of the live connection; nothing personal travels on it.
          live: auctionState(auction) !== "ENDED" && liveHasRoom() ? liveStreamUrl(auction.id, process.env.SHOPIFY_APP_URL || url.origin) : null,
          canWatch: Boolean(watchPlan?.emails),
          watching,
          watchers: watcherCount,
          bidders: publicBids.length,
          history: (auction.events || []).map((e) => ({
            bidder: maskedBidder(e.bidderId),
            mine: Boolean(loggedInCustomerId) && e.bidderId === loggedInCustomerId,
            amount: e.amount,
            at: e.createdAt,
          })),
          bids: publicBids.map(({ amount, createdAt }) => ({ amount, createdAt })),
        }
      : null,
  });
};

// Buy It Now: the shopper buys at the posted price. Inside one transaction (with the same row lock a bid uses, so a bid
// and a purchase can never both succeed) this records an instant winning bid at that price and ends the auction. The
// normal settlement then sends the winner invoice within moments.
async function handleBuyNow({ shop, productId, customerId }) {
  if (!shop || !productId) return Response.json({ error: "Missing shop or product." }, { status: 400 });
  const found = await prisma.auction.findFirst({ where: { shop, productId }, orderBy: { createdAt: "desc" } });
  if (!found) return Response.json({ error: "Auction not found." }, { status: 404 });
  if (found.pointsOnly) return Response.json({ error: "This auction is bid in points, so it has no Buy It Now." }, { status: 409 });

  const result = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Auction" WHERE "id" = ${found.id} FOR UPDATE`;
      const current = await tx.auction.findUnique({ where: { id: found.id } });
      if (!current) return { error: "Auction not found." };

      const bidCount = await tx.bid.count({ where: { auctionId: current.id } });
      const offer = buyNowOffer({
        buyNowPrice: current.buyNowPrice,
        reservePrice: current.reservePrice,
        startingBid: current.startingBid,
        bidCount: Math.max(bidCount, current.bidCount || 0),
        startsAt: current.startsAt,
        endsAt: current.endsAt,
        now: new Date(),
      });
      if (!offer.available) return { error: offer.reason };

      await tx.bid.create({
        data: { auctionId: current.id, bidderId: customerId, bidderEmail: null, amount: offer.price, maxBid: offer.price },
      });
      await tx.bidEvent.create({ data: { auctionId: current.id, bidderId: customerId, amount: offer.price } });
      await tx.auction.update({
        where: { id: current.id },
        data: { currentBid: offer.price, bidCount: { increment: 1 }, endsAt: new Date() },
      });
      return { success: true, bought: true, price: offer.price };
    },
    { timeout: 10000 },
  );

  console.log(
    "[HELLFIRE BUYNOW]",
    JSON.stringify({ auctionId: found.id, productId, customerId, accepted: !result.error, reason: result.error || null, price: result.price ?? null }),
  );

  if (result.error) return Response.json(result, { status: 409 });
  memoDelete("auction:" + shop + "|" + productId); // everyone sees the auction as ended on their next refresh
  const told = publish(found.id, "update");
  if (told) console.log("[HELLFIRE LIVE]", JSON.stringify({ auctionId: found.id, kind: "buy-now", told }));
  return Response.json(result);
}

export const action = async ({ request }) => {
  const { session } = await proxyAuth(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");
  const customerId = url.searchParams.get("logged_in_customer_id");

  if (!customerId) {
    return Response.json({ error: "Please sign in to place a bid." }, { status: 401 });
  }

  const blockedBidder = shop
    ? await prisma.blockedBidder.findUnique({ where: { shop_customerId: { shop, customerId } } })
    : null;
  if (blockedBidder) {
    return Response.json({ error: "You can't place bids on this store's auctions." }, { status: 403 });
  }

  // The store's "who can bid" rule. With the default (anyone signed in) nothing is looked up.
  if (shop) {
    const rules = await memo("settings:" + shop, 10_000, () => getShopSettings(shop));
    const verdict = await checkBidder(shop, customerId, rules.bidderRule, rules.approvedTag);
    if (!verdict.ok) return Response.json({ error: verdict.message }, { status: 403 });
  }

  // Anti-sniping is an Inferno-only option: it only applies while the store is on that plan.
  const extendAllowed = shop ? Boolean((await getShopPlan(shop)).autoExtend) : false;

  const lastAt = lastBidAt.get(customerId) || 0;
  if (Date.now() - lastAt < BID_COOLDOWN_MS) {
    return Response.json({ error: "You're bidding too fast. Please wait a second and try again." }, { status: 429 });
  }
  if (lastBidAt.size > 10000) lastBidAt.clear();
  lastBidAt.set(customerId, Date.now());

  const formData = await request.formData();
  const productId = normalizeProductId(
    formData.get("product_id")?.toString() || url.searchParams.get("product_id"),
  );
  if (formData.get("intent") === "buy-now") {
    return handleBuyNow({ shop, productId, customerId });
  }
  let amount = Math.round(Number(formData.get("amount")) * 100) / 100;

  if (!shop || !productId || !Number.isFinite(amount) || amount <= 0) {
    return Response.json({ error: "Enter a valid bid." }, { status: 400 });
  }
  if (amount > MAX_ALLOWED_BID) {
    return Response.json({ error: "That bid is above the allowed maximum." }, { status: 400 });
  }

  const auction = await prisma.auction.findFirst({ where: { shop, productId }, orderBy: { createdAt: "desc" } });
  if (!auction) {
    return Response.json({ error: "Auction not found." }, { status: 404 });
  }

  const now = new Date();
  // Member perks: members-only auctions, early access for top tiers, auctions bid in reward points.
  let early = false;
  if (hasPerks(auction)) {
    const member = await auctionMember(shop, customerId).catch(() => null);
    if (member) {
      const access = auctionAccess(auction, member.rank, now);
      const names = member.tiers.map((t) => t.name);
      if (access.reason === "members") {
        const need = names[Math.min(auction.minTierRank, names.length - 1)];
        return Response.json({ error: `This auction is for ${need} members${auction.minTierRank < names.length - 1 ? " and up" : ""}. You're ${names[member.rank] || names[0]} right now.` }, { status: 403 });
      }
      early = access.early;
    } else if (auction.pointsOnly) {
      return Response.json({ error: "This store's rewards program is off, so points bids can't be placed right now." }, { status: 409 });
    }
    if (auction.pointsOnly) {
      amount = Math.floor(amount);
      if (amount < 1) return Response.json({ error: "Enter a bid in whole points." }, { status: 400 });
      const free = (member?.points || 0) - (await pointsHeld(shop, customerId, auction.id));
      if (amount > free) {
        return Response.json({ error: `You have ${Math.max(0, free).toLocaleString("en-US")} points free to bid. Your maximum bid can't be more than that.` }, { status: 409 });
      }
    }
  }
  if (now < auction.startsAt && !early) {
    return Response.json({ error: "This auction has not started yet." }, { status: 400 });
  }
  if (now >= auction.endsAt) {
    return Response.json({ error: "This auction has ended." }, { status: 400 });
  }

  const result = await prisma.$transaction(
    async (tx) => {
      // One bid at a time per auction: lock the row, then re-check everything.
      await tx.$queryRaw`SELECT "id" FROM "Auction" WHERE "id" = ${auction.id} FOR UPDATE`;

      const current = await tx.auction.findUnique({ where: { id: auction.id } });
      if (!current) return { error: "Auction not found." };

      const transactionNow = new Date();
      if (transactionNow < current.startsAt && !early) return { error: "This auction has not started yet." };
      if (transactionNow >= current.endsAt) return { error: "This auction has ended." };

      const preBids = await tx.bid.findMany({ where: { auctionId: current.id } });
      const minRaw = nextMinimumBid({
        startingBid: current.startingBid,
        currentBid: current.currentBid,
        hasBids: preBids.length > 0,
      });
      const minimumBid = current.pointsOnly ? wholePoints(minRaw) : minRaw;
      const existing = preBids.find((bid) => bid.bidderId === customerId) || null;
      const oldMax = existing ? Number(existing.maxBid || existing.amount) : 0;

      if (amount < minimumBid) {
        return { error: "Your maximum bid must be at least the minimum bid." };
      }
      if (existing && amount <= oldMax) {
        return { error: "Your maximum bid is already at or above that amount." };
      }

      if (existing) {
        await tx.bid.update({ where: { id: existing.id }, data: { maxBid: amount, createdAt: new Date() } });
      } else {
        await tx.bid.create({
          data: {
            auctionId: current.id,
            bidderId: customerId,
            bidderEmail: null,
            amount: minimumBid,
            maxBid: amount,
          },
        });
      }

      const bids = await tx.bid.findMany({ where: { auctionId: current.id } });
      const outcome = resolveProxyBids({
        startingBid: current.startingBid,
        currentBid: current.currentBid,
        reservePrice: current.reservePrice,
        bids,
      });
      // Points auctions only ever show whole points (never more than the leader's own maximum, which is whole).
      if (current.pointsOnly) {
        outcome.price = wholePoints(outcome.price);
        for (const k of Object.keys(outcome.amounts)) outcome.amounts[k] = wholePoints(outcome.amounts[k]);
      }

      for (const bid of bids) {
        const newAmount = outcome.amounts[bid.id];
        if (Number(bid.amount) !== newAmount) {
          await tx.bid.update({ where: { id: bid.id }, data: { amount: newAmount } });
        }
      }

      const mineNow = bids.find((b) => b.bidderId === customerId);
      await tx.bidEvent.create({
        data: { auctionId: current.id, bidderId: customerId, amount: mineNow ? outcome.amounts[mineNow.id] : outcome.price },
      });

      // Anti-sniping (optional per auction): a bid in the last 2 minutes pushes the end out to 2 minutes from now.
      const extendNow = Boolean(current.autoExtend) && extendAllowed && current.endsAt.getTime() - Date.now() <= 2 * 60_000;
      const updated = await tx.auction.update({
        where: { id: current.id },
        data: {
          currentBid: outcome.price,
          bidCount: { increment: 1 },
          ...(extendNow ? { endsAt: new Date(Date.now() + 2 * 60_000) } : {}),
        },
      });

      return {
        success: true,
        currentBid: outcome.price,
        maximumBid: amount,
        isHighBidder: outcome.leaderId === customerId,
        nextIncrement: bidIncrement(outcome.price),
        bidCount: updated.bidCount,
        leaderChanged: preBids.length > 0 && outcome.leaderId !== (preBids.slice().sort((a, b) => Number(b.maxBid) - Number(a.maxBid) || new Date(a.createdAt) - new Date(b.createdAt))[0]?.bidderId),
        previousLeaderId: preBids.slice().sort((a, b) => Number(b.maxBid) - Number(a.maxBid) || new Date(a.createdAt) - new Date(b.createdAt))[0]?.bidderId || null,
      };
    },
    { timeout: 10000 },
  );

  console.log(
    "[HELLFIRE BID]",
    JSON.stringify({
      auctionId: auction.id,
      productId,
      customerId,
      maxBidEntered: amount,
      accepted: !result.error,
      reason: result.error || null,
      currentBid: result.currentBid ?? null,
      bidCount: result.bidCount ?? null,
      isHighBidder: result.isHighBidder ?? null,
      leaderChanged: result.leaderChanged ?? null,
    }),
  );

  if (result.error) {
    return Response.json(result, { status: 409 });
  }

  // New bid: everyone sees it on their very next refresh, and everyone watching live is told right now.
  memoDelete("auction:" + shop + "|" + productId);
  const told = publish(auction.id, "update");
  if (told) console.log("[HELLFIRE LIVE]", JSON.stringify({ auctionId: auction.id, kind: "bid", told }));

  // Outbid notice for whoever just lost the lead (runs after the bid is saved; never blocks it).
  if (result.leaderChanged && result.previousLeaderId && result.previousLeaderId !== customerId) {
    notifyOutbid({
      shop,
      auction,
      outbidCustomerId: result.previousLeaderId,
      currentBid: result.currentBid,
    });
  }

  // Rewards: a bid this week keeps the bidder's weekly streak going (only if the store has rewards on; never blocks the bid).
  onBid(shop, { id: customerId }).catch((e) => console.error("[REWARDS] streak", e?.message || e));
  // Points auctions: points held for the leader changed, so both shoppers' Rewards panels refresh.
  if (auction.pointsOnly) {
    forgetViews(shop, customerId);
    if (result.previousLeaderId) forgetViews(shop, result.previousLeaderId);
    memoDelete("perk:" + shop + "|" + customerId);
  }

  const { previousLeaderId: _hidden, ...publicResult } = result;
  return Response.json(publicResult);
};
