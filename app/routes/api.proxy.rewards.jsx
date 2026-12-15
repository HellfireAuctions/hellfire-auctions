import { proxyAuth } from "../proxy-auth.server";
import { unauthenticated } from "../shopify.server";
import { shopCurrency } from "../currency.server";
import { memberView, redeem, setBirthday, claimShare } from "../rewards.server";
import { rewardsAllowed } from "../rewards-shopify.server";

// Storefront rewards panel: GET shows the shopper's points (or how the program works when signed out),
// POST turns points into store credit (or, with intent=birthday, saves the shopper's birthday once). Shopify signs every request; the shopper's id comes from Shopify, not the page.
export const loader = async ({ request }) => {
  const { session } = await proxyAuth(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");
  const customerId = url.searchParams.get("logged_in_customer_id") || null;
  if (!shop) return Response.json({ enabled: false }, { status: 400 });
  if (!rewardsAllowed(shop)) return Response.json({ enabled: false });
  const view = await memberView(shop, customerId);
  return Response.json(view, { headers: { "Cache-Control": "private, no-store" } });
};

const lastTry = new Map();

export const action = async ({ request }) => {
  const { session } = await proxyAuth(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");
  const customerId = url.searchParams.get("logged_in_customer_id");
  if (!customerId) return Response.json({ ok: false, error: "Please sign in." }, { status: 401 });
  if (!rewardsAllowed(shop)) return Response.json({ ok: false, error: "Rewards are off for this store." }, { status: 404 });

  const key = `${shop}|${customerId}`;
  if (Date.now() - (lastTry.get(key) || 0) < 3000) {
    return Response.json({ ok: false, error: "Please wait a moment." }, { status: 429 });
  }
  if (lastTry.size > 10000) lastTry.clear();
  lastTry.set(key, Date.now());

  const form = await request.formData();
  if (form.get("intent") === "share") {
    const result = await claimShare(shop, customerId);
    return Response.json(result, { status: result.ok || result.already ? 200 : 409 });
  }
  if (form.get("intent") === "birthday") {
    const result = await setBirthday(shop, customerId, form.get("month"), form.get("day"));
    return Response.json(result, { status: result.ok ? 200 : 409 });
  }
  const dollars = Number(form.get("dollars"));
  const requestId = String(form.get("request_id") || "").slice(0, 64) || undefined;
  const { admin } = await unauthenticated.admin(shop);
  const result = await redeem({
    shop, customerId, dollars, admin, currency: await shopCurrency(shop),
    requestId: requestId ? `${customerId}:${requestId}` : undefined,
  });
  return Response.json(result, { status: result.ok ? 200 : 409 });
};
