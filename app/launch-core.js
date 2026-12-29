// A product on the calendar: turns Shopify's answer into what the page needs. Before the launch moment the price and the
// product's address are left out completely, so nobody can find them early by looking inside the page.
export const PRODUCT_ID = /^gid:\/\/shopify\/Product\/\d{1,20}$/;

export const PRODUCT_QUERY = `#graphql
  query CalendarProducts($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on Product {
        id title handle status onlineStoreUrl tracksInventory totalInventory
        featuredMedia { preview { image { url } } }
        priceRangeV2 { minVariantPrice { amount currencyCode } maxVariantPrice { amount } }
        compareAtPriceRange { maxVariantCompareAtPrice { amount } }
        media(first: 20) { nodes { mediaContentType preview { image { url } } ... on Video { sources { url mimeType height } } } }
      }
    }
  }`;

const sized = (url, width) => {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return "";
    u.searchParams.set("width", String(width));
    return u.href;
  } catch {
    return "";
  }
};

export function readProducts(nodes) {
  const map = new Map();
  for (const n of Array.isArray(nodes) ? nodes : []) {
    if (!n?.id) continue;
    const media = n.media?.nodes || [];
    // The smallest clear version: a phone on mobile data shouldn't load a 1080p file for a small box.
    const video = media.find((m) => m.mediaContentType === "VIDEO" && m.sources?.length);
    const mp4 = (video?.sources || []).filter((s) => /mp4/.test(s.mimeType || "") && /^https:/.test(s.url || "")).sort((a, b) => a.height - b.height);
    const source = mp4.find((s) => s.height >= 480) || mp4[mp4.length - 1];
    const photo = n.featuredMedia?.preview?.image?.url || media.find((m) => m.preview?.image?.url)?.preview.image.url || "";
    const min = Number(n.priceRangeV2?.minVariantPrice?.amount), max = Number(n.priceRangeV2?.maxVariantPrice?.amount), was = Number(n.compareAtPriceRange?.maxVariantCompareAtPrice?.amount);
    let path = null;
    if (n.status === "ACTIVE" && n.onlineStoreUrl) {
      try { path = new URL(n.onlineStoreUrl).pathname; } catch { /* not on the store */ }
    }
    map.set(n.id, {
      name: n.title || "", status: n.status || "", path, photo: photo ? sized(photo, 900) : "", thumb: photo ? sized(photo, 240) : "",
      video: source?.url || "", poster: video?.preview?.image?.url ? sized(video.preview.image.url, 900) : "",
      price: Number.isFinite(min) ? min : null, from: max > min, was: was > min ? was : null, currency: n.priceRangeV2?.minVariantPrice?.currencyCode || "USD",
      soldOut: Boolean(n.tracksInventory) && Number(n.totalInventory) <= 0,
    });
  }
  return map;
}

// What one calendar item carries about its product. `startMs` is the launch moment, `endMs` when a deal is over.
export function launchFields(event, product, { startMs, endMs, now }) {
  if (!event.productId || !product) return event.deal ? { deal: event.deal } : {};
  const live = now >= startMs, ended = event.kind === "DEAL" && now >= endMs;
  return {
    product: product.name, media: product.photo, thumb: product.thumb, video: product.video, poster: product.poster || product.photo, deal: event.deal || "",
    launch: new Date(startMs).toISOString(), live, ended, ...(event.kind === "DEAL" ? { dealEnds: new Date(endMs).toISOString() } : {}),
    ...(live && !ended && product.path ? { link: product.path, price: product.price, from: product.from, was: product.was, currency: product.currency, soldOut: product.soldOut } : { link: event.link || "" }),
  };
}
