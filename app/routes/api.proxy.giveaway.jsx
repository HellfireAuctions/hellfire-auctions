import { proxyAuth } from "../proxy-auth.server";
import { drawsAllowed, enterDraw, leaveDraw, shopDraw } from "../draws.server";
import { drawPage, noDraw } from "../draw-page";

// The giveaway page: /apps/hellfire-auctions/giveaway (?g=ID for one in particular). ?json=1 is what an open page asks for.
// POST enters the signed-in shopper, or takes them out again.
const NO_STORE = { "Cache-Control": "private, no-store" };
const tries = new Map();
function tooFast(key, max) {
  const now = Date.now();
  if (tries.size > 5000) tries.clear();
  const t = tries.get(key);
  if (!t || now - t.at > 60_000) { tries.set(key, { at: now, n: 1 }); return false; }
  t.n += 1;
  return t.n > max;
}

export const loader = async ({ request }) => {
  const { session } = await proxyAuth(request);
  const url = new URL(request.url), json = url.searchParams.get("json") === "1";
  const shop = session?.shop || url.searchParams.get("shop"), customerId = url.searchParams.get("logged_in_customer_id") || null;
  const state = shop && drawsAllowed(shop) ? await shopDraw(shop, url.searchParams.get("g"), customerId) : null;
  if (json) {
    if (!state) return Response.json({ gone: true }, { headers: NO_STORE });
    // The names are only sent again when somebody came in or left.
    if (!state.order && Number(url.searchParams.get("have")) === state.names.length) delete state.names;
    return Response.json({ state }, { headers: NO_STORE });
  }
  return new Response(state ? drawPage({ state, signedIn: Boolean(customerId) }) : noDraw(), { headers: { "Content-Type": "application/liquid", ...NO_STORE } });
};

export const action = async ({ request }) => {
  const { session } = await proxyAuth(request);
  const url = new URL(request.url), shop = session?.shop || url.searchParams.get("shop"), customerId = url.searchParams.get("logged_in_customer_id");
  if (!shop || !drawsAllowed(shop)) return Response.json({ error: "gone" }, { headers: NO_STORE });
  if (!customerId) return Response.json({ error: "signin" }, { headers: NO_STORE });
  if (tooFast(shop + "|" + customerId, 12)) return Response.json({ error: "busy" }, { headers: NO_STORE });
  const form = await request.formData(), id = String(form.get("g") || "");
  const r = form.get("intent") === "leave" ? await leaveDraw(shop, id, customerId) : await enterDraw(shop, id, customerId);
  return Response.json({ ...r, state: await shopDraw(shop, id, customerId) }, { headers: NO_STORE });
};
