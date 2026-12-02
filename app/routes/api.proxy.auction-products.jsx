import { proxyAuth } from "../proxy-auth.server";
import prisma from "../db.server";
import { cached } from "../live-cache.server";

export const loader = async ({ request }) => {
  // Always verify the Shopify app proxy signature (no localhost bypass).
  const { session } = await proxyAuth(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");

  if (!shop) {
    return Response.json({ error: "Missing shop." }, { status: 400 });
  }

  // Storefront pages ask this on every visit, so the list is kept in memory until an auction is added, changed or
  // removed (see live-cache.server.js); browsing never wakes the database.
  const auctionProductIds = await cached("auction-products:" + shop, async () => {
    const auctions = await prisma.auction.findMany({
      where: { shop },
      select: { productId: true },
    });
    return auctions.map((auction) => auction.productId.replace("gid://shopify/Product/", ""));
  });

  return Response.json({ auctionProductIds });
};
