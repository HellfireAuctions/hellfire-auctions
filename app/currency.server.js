import { unauthenticated } from "./shopify.server";

// The store's own currency (cached for a day: looking it up reads the store's login from the database, so an hourly
// refresh would wake the database every hour just for this) and one money formatter for server-built text.
const cache = new Map();
const CURRENCY_CACHE_MS = 24 * 60 * 60_000;

export async function shopCurrency(shop) {
  const hit = cache.get(shop);
  if (hit && Date.now() - hit.at < CURRENCY_CACHE_MS) return hit.code;
  try {
    const { admin } = await unauthenticated.admin(shop);
    const response = await admin.graphql(`#graphql
      query ShopCurrency { shop { currencyCode } }`);
    const code = (await response.json())?.data?.shop?.currencyCode || "USD";
    cache.set(shop, { at: Date.now(), code });
    return code;
  } catch {
    // Remember the failure for 10 minutes, so a Shopify hiccup doesn't cause a lookup (and a database read) per request.
    const code = hit?.code || "USD";
    cache.set(shop, { at: Date.now() - CURRENCY_CACHE_MS + 10 * 60_000, code });
    return code;
  }
}

export function formatMoney(value, currency = "USD") {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD" }).format(Number(value || 0));
  } catch {
    return "$" + Number(value || 0).toFixed(2);
  }
}
