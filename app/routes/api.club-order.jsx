import crypto from "node:crypto";
import { makeClubOrder, cancelClubOrder } from "../club-order.server";

// The Hellfire Club (live.hellfirefrags.com) sends a paid order here, and this makes the matching $0 Shopify order so
// the owner can print the label in Shopify. Server to server only, signed with CLUB_SECRET like /api/club-points:
// the header x-hf-signature is the hex HMAC-SHA256 of the raw body. Requests older than 10 minutes are refused.

export const loader = async () => Response.json({ ok: false }, { status: 405 });

export const action = async ({ request }) => {
  const secret = process.env.CLUB_SECRET || "";
  if (secret.length < 32) return Response.json({ ok: false, error: "not set up" }, { status: 503 });
  const raw = await request.text();
  if (raw.length > 50_000) return Response.json({ ok: false }, { status: 413 });
  const sig = String(request.headers.get("x-hf-signature") || "");
  const want = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) {
    return Response.json({ ok: false, error: "bad signature" }, { status: 401 });
  }
  let body;
  try { body = JSON.parse(raw); } catch { return Response.json({ ok: false }, { status: 400 }); }
  if (Math.abs(Date.now() - Number(body.sentAt || 0)) > 10 * 60_000) return Response.json({ ok: false, error: "too old" }, { status: 400 });
  if (body.action !== "create" && body.action !== "cancel") return Response.json({ ok: false, error: "unknown action" }, { status: 400 });

  const shop = String(process.env.CLUB_SHOP || "onlyultrafrags.myshopify.com").toLowerCase();
  try {
    const result = body.action === "cancel" ? await cancelClubOrder(shop, body) : await makeClubOrder(shop, body);
    console.log("[CLUB ORDER]", JSON.stringify({ code: body.code, ...result }));
    return Response.json(result, { status: result.ok ? 200 : 422 });
  } catch (e) {
    console.error("[CLUB ORDER] failed", body.code, e?.message || e);
    return Response.json({ ok: false, error: "try again" }, { status: 500 });
  }
};
