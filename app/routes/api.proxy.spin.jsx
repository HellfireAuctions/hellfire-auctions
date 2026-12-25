import { proxyAuth } from "../proxy-auth.server";
import { rewardsAllowed } from "../rewards-shopify.server";
import { getProgram } from "../rewards.server";
import { findSpin, getWheel, resultFor, takeSpin, wheelShop, wheelView } from "../wheel.server";
import { wheelPage } from "../wheel-page";

// The first-order prize wheel: /apps/hellfire-auctions/spin?c=CONFIRMATION-NUMBER (from the thank-you page, the email or
// the Rewards panel). ?demo=1 is a practice wheel that gives nothing away. POST takes the spin.
const NO_STORE = { "Cache-Control": "private, no-store" };
const tries = new Map(); // guessing confirmation numbers is hopeless, but don't let anyone hammer it either
function tooFast(key, max) {
  const now = Date.now();
  if (tries.size > 5000) tries.clear();
  const t = tries.get(key);
  if (!t || now - t.at > 60_000) { tries.set(key, { at: now, n: 1 }); return false; }
  t.n += 1;
  return t.n > max;
}
const ipOf = (request) => String(request.headers.get("x-forwarded-for") || "?").split(",")[0].trim();

export const loader = async ({ request }) => {
  const { session } = await proxyAuth(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");
  const ok = shop && rewardsAllowed(shop) && wheelShop(shop);
  const wantsJson = url.searchParams.get("json") === "1";
  if (!ok) return wantsJson ? Response.json({ found: false }, { status: 404, headers: NO_STORE }) : page("<p>There's no prize wheel in this store.</p>");
  const demo = url.searchParams.get("demo") === "1";
  if (!demo && tooFast(`g|${ipOf(request)}`, 60)) return wantsJson ? Response.json({ found: false }, { status: 429, headers: NO_STORE }) : page("<p>Please wait a minute and try again.</p>");
  const spin = demo ? null : await findSpin(shop, url.searchParams.get("c"));
  if (wantsJson) return Response.json({ found: Boolean(spin) }, { headers: NO_STORE });
  const on = demo || spin || (await getWheel(shop)).enabled;
  if (!on) return page("<p>The prize wheel isn't running right now.</p>");
  return page(wheelPage({ ...(await wheelView(shop, spin)), found: Boolean(spin), demo }));
};

function page(html) {
  return new Response(`{% layout 'theme' %}{% raw %}<div class="page-width" style="max-width:1100px;margin:0 auto;padding:28px 16px 60px">${html}</div>{% endraw %}`,
    { headers: { "Content-Type": "application/liquid", ...NO_STORE } });
}

export const action = async ({ request }) => {
  const { session } = await proxyAuth(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");
  if (!shop || !rewardsAllowed(shop) || !wheelShop(shop)) return Response.json({ ok: false, error: "There's no prize wheel here." }, { status: 404, headers: NO_STORE });
  if (tooFast(`p|${ipOf(request)}`, 20)) return Response.json({ ok: false, error: "Please wait a minute and try again." }, { status: 429, headers: NO_STORE });
  const form = await request.formData();
  try {
    const r = await takeSpin(shop, form.get("c"));
    if (!r.ok) return Response.json({ ok: false, error: r.error }, { status: 409, headers: NO_STORE });
    if (r.prize !== "again") console.log("[WHEEL] spin", JSON.stringify({ shop, order: r.spin.orderName, prize: r.prize, delivered: r.spin.delivered, already: Boolean(r.already) }));
    return Response.json({ ok: true, prize: r.prize, result: r.prize === "again" ? null : resultFor(r.spin, await getProgram(shop)) }, { headers: NO_STORE });
  } catch (e) {
    console.error("[WHEEL] spin failed", e?.message || e);
    return Response.json({ ok: false, error: "The wheel got stuck. Your spin is safe, please try again." }, { status: 500, headers: NO_STORE });
  }
};
