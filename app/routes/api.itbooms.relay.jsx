import crypto from "node:crypto";
import { unauthenticated } from "../shopify.server";

// It Booms plug (the store side of the It Booms connection). The It Booms brain never gets the store's password or
// token: it asks this app for one of a few fixed operations, signed with ITBOOMS_PLUG_SECRET, and this app runs it.
// Allowed: read products, read one product, change a product's SEO title/description or its description.
// Everything else is refused here, on top of It Booms' own human-only rules (prices, stock, orders, customers...).
// Only stores listed in ITBOOMS_SHOPS can be reached.

const OPS = {
  products: `#graphql
    query Products($cursor: String) {
      products(first: 50, after: $cursor) {
        pageInfo { hasNextPage endCursor }
        nodes {
          id title handle status productType vendor tags descriptionHtml onlineStoreUrl createdAt
          seo { title description }
          totalInventory
          priceRangeV2 { minVariantPrice { amount currencyCode } maxVariantPrice { amount } }
          media(first: 10) { nodes { ... on MediaImage { id alt image { url } } } }
        }
      }
    }`,
  product: `#graphql
    query Product($id: ID!) { product(id: $id) { id descriptionHtml seo { title description } } }`,
  productUpdate: `#graphql
    mutation Update($product: ProductUpdateInput!) {
      productUpdate(product: $product) {
        product { id descriptionHtml seo { title description } }
        userErrors { field message }
      }
    }`,
};

// productUpdate may only carry these fields (no price, stock, status, variants, publishing...).
const UPDATE_FIELDS = new Set(["id", "seo", "descriptionHtml"]);

export const loader = () => new Response("Not found", { status: 404 });

export const action = async ({ request }) => {
  const secret = process.env.ITBOOMS_PLUG_SECRET || "";
  if (secret.length < 32) return Response.json({ errors: ["plug off"] }, { status: 503 });
  const raw = await request.text();
  const sig = String(request.headers.get("x-hf-signature") || "");
  const want = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) {
    return Response.json({ errors: ["bad signature"] }, { status: 401 });
  }
  let body;
  try { body = JSON.parse(raw); } catch { return Response.json({ errors: ["bad body"] }, { status: 400 }); }
  if (Math.abs(Date.now() - Number(body.sentAt || 0)) > 10 * 60_000) return Response.json({ errors: ["too old"] }, { status: 400 });

  const shop = String(body.shop || "").toLowerCase();
  const allowed = String(process.env.ITBOOMS_SHOPS || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  if (!allowed.includes(shop)) return Response.json({ errors: ["store not connected to It Booms"] }, { status: 403 });

  const query = OPS[body.op];
  if (!query) return Response.json({ errors: [`operation not allowed: ${body.op}`] }, { status: 403 });
  const variables = body.variables && typeof body.variables === "object" ? body.variables : {};
  if (body.op === "productUpdate") {
    const p = variables.product || {};
    const bad = Object.keys(p).filter((k) => !UPDATE_FIELDS.has(k));
    if (bad.length || !String(p.id || "").startsWith("gid://shopify/Product/")) {
      return Response.json({ errors: [`refusing fields: ${bad.join(", ") || "id"}`] }, { status: 403 });
    }
    if (p.seo && Object.keys(p.seo).some((k) => !["title", "description"].includes(k))) {
      return Response.json({ errors: ["refusing seo fields"] }, { status: 403 });
    }
  }

  try {
    const { admin } = await unauthenticated.admin(shop);
    const res = await admin.graphql(query, { variables });
    const json = await res.json();
    console.log("[ITBOOMS RELAY]", JSON.stringify({ shop, op: body.op, ok: !json.errors }));
    return Response.json(json);
  } catch (e) {
    console.error("[ITBOOMS RELAY] failed", body.op, e?.message || e);
    return Response.json({ errors: [String(e?.message || e).slice(0, 300)] }, { status: 502 });
  }
};
