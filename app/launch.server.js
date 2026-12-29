import { unauthenticated } from "./shopify.server";
import { PRODUCT_ID, PRODUCT_QUERY, readProducts } from "./launch-core.js";

const memory = new Map(); // "shop|ids" -> { at, map, busy }
const FRESH_MS = 60_000;

// Photos, video, price and stock, straight from Shopify, at most once a minute. If Shopify can't be reached the last
// answer is used, and the calendar opens either way.
export async function productsFor(shop, productIds) {
  const ids = [...new Set(productIds.filter((id) => PRODUCT_ID.test(id || "")))].sort().slice(0, 100);
  if (!ids.length) return new Map();
  const key = shop + "|" + ids.join(",");
  if (memory.size > 500) memory.clear();
  const hit = memory.get(key) || { at: 0, map: new Map(), busy: null };
  memory.set(key, hit);
  if (Date.now() - hit.at < FRESH_MS) return hit.map;
  hit.busy ||= (async () => {
    try {
      const { admin } = await unauthenticated.admin(shop);
      const map = new Map();
      for (let i = 0; i < ids.length; i += 25) {
        const json = await (await admin.graphql(PRODUCT_QUERY, { variables: { ids: ids.slice(i, i + 25) } })).json();
        if (json?.errors || !Array.isArray(json?.data?.nodes)) throw new Error(JSON.stringify(json?.errors || json).slice(0, 300));
        for (const [id, product] of readProducts(json.data.nodes)) map.set(id, product);
      }
      hit.map = map;
      hit.at = Date.now();
    } catch (error) {
      console.error("[calendar] products could not be read:", error?.message || error);
      hit.at = Date.now() - FRESH_MS + 10_000; // try again in 10 seconds
    } finally {
      hit.busy = null;
    }
  })();
  await hit.busy;
  return hit.map;
}
