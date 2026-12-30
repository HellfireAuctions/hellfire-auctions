import { proxyAuth } from "../proxy-auth.server";
import { rewardsAllowed } from "../rewards-shopify.server";
import { rewardsPaid } from "../rewards.server";
import { liquidText } from "../rewards-i18n";

// The full Rewards page customers can open on the store: /apps/hellfire-auctions/my-rewards.
// Shopify wraps it in the store's own theme (header, footer, fonts). The page itself is drawn by the Rewards
// script (rewards.js, part of the theme embed), which fills the box below with the shopper's points, tiers,
// ways to earn and cash-in, dressed in the store's colors. No customer data is in this HTML.

// The owner's free live games page (only on the store it belongs to, never on other stores using this app).
const GAMES_SHOP = "onlyultrafrags.myshopify.com";
const GAMES_URL = "https://live.hellfirefrags.com/games";
const gamesCard = `
  <style>
    .hf-games{display:flex;align-items:stretch;margin:0 0 24px;border-radius:18px;overflow:hidden;background:#07444f;color:#fff;text-decoration:none}
    .hf-games i{flex:0 0 42%;min-height:170px;background:#07444f url(${GAMES_URL}/share.png) left top/auto 154% no-repeat}
    .hf-games div{flex:1;padding:20px 24px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:6px}
    .hf-games strong{font-size:26px;line-height:1.1;color:#fff}
    .hf-games span{font-size:16px;line-height:1.4;color:#cfe6e6}
    .hf-games b{margin-top:8px;background:#ffd23f;color:#3a2500;border-radius:12px;padding:11px 20px;font-size:16px}
    .hf-games:focus-visible{outline:4px solid #ff8a2b;outline-offset:3px}
    @media (max-width:640px){.hf-games{flex-direction:column}.hf-games i{flex:none;aspect-ratio:3/1;min-height:0;background-size:100% auto}}
  </style>
  <a class="hf-games" href="${GAMES_URL}" target="_blank" rel="noopener">
    <i aria-hidden="true"></i>
    <div><strong>Play our free live games</strong><span>Type your name, watch live and win prizes. It's free to enter.</span><b>Take me to the games</b></div>
  </a>`;

export const loader = async ({ request }) => {
  const { session } = await proxyAuth(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");
  const on = shop && rewardsAllowed(shop) && (await rewardsPaid(shop));
  const body = on
    ? `{% layout 'theme' %}
<div class="page-width" style="max-width:1180px;margin:0 auto;padding:28px 20px 60px">${shop.toLowerCase() === GAMES_SHOP ? gamesCard : ""}
  <div id="hellfire-rewards-page" data-hf-page="1" style="display:block!important;min-height:60vh">
    <p style="opacity:.7">${liquidText("Loading your rewards…")}</p>
  </div>
  <noscript>${liquidText("Please turn on JavaScript to see your rewards.")}</noscript>
</div>`
    : `{% layout 'theme' %}<div class="page-width" style="padding:40px 20px"><p>${liquidText("Rewards aren't available in this store yet.")}</p></div>`;
  return new Response(body, { headers: { "Content-Type": "application/liquid", "Cache-Control": "private, no-store" } });
};
