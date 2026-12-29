import { cartEvent, cartNotice } from "../live-carts.server";

// Shopify tells the app when a cart, a checkout or an order changes, only for stores that turned Live Carts on.
export const action = async ({ request }) => {
  const notice = cartNotice(request.headers, Buffer.from(await request.arrayBuffer()));
  if (notice.status !== 200) return new Response(undefined, { status: notice.status });
  try {
    await cartEvent(notice.shop, notice.topic, notice.payload);
  } catch (error) {
    console.error(`[carts] ${notice.topic} failed:`, error?.message || error);
    return new Response("Error", { status: 500 }); // Shopify sends it again
  }
  return new Response();
};
