import crypto from "node:crypto";
import { onClubOrder } from "../rewards.server";

// The Hellfire Club (live.hellfirefrags.com) tells the app when an order is marked paid, or stops being paid, so the
// buyer earns (or loses) rewards points in the store. Server to server only, signed with CLUB_SECRET:
// the header x-hf-signature is the hex HMAC-SHA256 of the raw body. Requests older than 10 minutes are refused.
export const loader = () => new Response("Not found", { status: 404 });

export const action = async ({ request }) => {
  const secret = process.env.CLUB_SECRET || "";
  if (secret.length < 32) return Response.json({ ok: false }, { status: 503 });
  const raw = await request.text();
  const sig = String(request.headers.get("x-hf-signature") || "");
  const want = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) {
    return Response.json({ ok: false, error: "bad signature" }, { status: 401 });
  }
  let body;
  try { body = JSON.parse(raw); } catch { return Response.json({ ok: false }, { status: 400 }); }
  if (Math.abs(Date.now() - Number(body.sentAt || 0)) > 10 * 60_000) return Response.json({ ok: false, error: "too old" }, { status: 400 });

  const shop = String(process.env.CLUB_SHOP || "onlyultrafrags.myshopify.com").toLowerCase();
  try {
    const result = await onClubOrder(shop, {
      orderId: String(body.orderId || "").slice(0, 40),
      email: body.email,
      name: String(body.name || "").slice(0, 80) || null,
      amount: body.amount,
      action: body.action,
    });
    console.log("[REWARDS CLUB]", JSON.stringify({ orderId: body.orderId, action: body.action, ...result }));
    return Response.json(result);
  } catch (e) {
    console.error("[REWARDS CLUB] failed", e?.message || e);
    return Response.json({ ok: false, error: "try again" }, { status: 500 });
  }
};
