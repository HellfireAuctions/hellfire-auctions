import { authenticate } from "../shopify.server";
import { readWebhook, guardWebhook } from "../webhook-guard.server";
import { onOrderPaid, onRefund } from "../rewards.server";

// Rewards: Shopify tells the app when an order is paid or refunded. Only stores that turned rewards on (and granted
// the order permission) are subscribed, and each event is counted once even if Shopify sends it twice.
export const action = async ({ request }) => {
  const { shop, topic, payload } = await readWebhook(request, authenticate);
  const normalized = String(topic).replaceAll("/", "_").toUpperCase();

  await guardWebhook(normalized, async () => {
    if (normalized === "ORDERS_PAID") {
      const r = await onOrderPaid(shop, payload);
      if (r?.applied) console.log("[REWARDS] order points", JSON.stringify({ shop, order: payload?.id, points: r.member?.points }));
    } else if (normalized === "REFUNDS_CREATE") {
      const r = await onRefund(shop, payload);
      if (r?.applied) console.log("[REWARDS] refund taken back", JSON.stringify({ shop, order: payload?.order_id }));
    }
  });

  return new Response();
};
