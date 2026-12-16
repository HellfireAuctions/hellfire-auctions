import { proxyAuth } from "../proxy-auth.server";
import { rewardsAllowed } from "../rewards-shopify.server";

// The full Rewards page customers can open on the store: /apps/hellfire-auctions/my-rewards.
// Shopify wraps it in the store's own theme (header, footer, fonts). The page itself is drawn by the Rewards
// script (rewards.js, part of the theme embed), which fills the box below with the shopper's points, tiers,
// ways to earn and cash-in, dressed in the store's colors. No customer data is in this HTML.
export const loader = async ({ request }) => {
  const { session } = await proxyAuth(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");
  const on = shop && rewardsAllowed(shop);
  const body = on
    ? `{% layout 'theme' %}
<div class="page-width" style="max-width:1180px;margin:0 auto;padding:28px 20px 60px">
  <div id="hellfire-rewards-page" data-hf-page="1" style="display:block!important;min-height:60vh">
    <p style="opacity:.7">Loading your rewards…</p>
  </div>
  <noscript>Please turn on JavaScript to see your rewards.</noscript>
</div>`
    : `{% layout 'theme' %}<div class="page-width" style="padding:40px 20px"><p>Rewards aren't available in this store yet.</p></div>`;
  return new Response(body, { headers: { "Content-Type": "application/liquid", "Cache-Control": "private, no-store" } });
};
