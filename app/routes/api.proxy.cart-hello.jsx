import { proxyAuth } from "../proxy-auth.server";
import { cartHello } from "../live-carts.server";

// A signed-in shopper's page names its cart once, so the owner sees a name instead of "Guest". Who they are comes from
// Shopify's signed address, never from the page. Nothing is sent back about them.
export const action = async ({ request }) => {
  const { session } = await proxyAuth(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");
  const customer = url.searchParams.get("logged_in_customer_id");
  const headers = { "Cache-Control": "private, no-store" };
  if (!shop || !customer) return Response.json({ on: false }, { headers });
  const form = await request.formData();
  return Response.json(await cartHello(shop, form.get("cart"), customer), { headers });
};
export const loader = () => new Response(undefined, { status: 405 });
