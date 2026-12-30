import { authenticate, unauthenticated } from "../shopify.server";
import { readWebhook, guardWebhook } from "../webhook-guard.server";
import { activeRewards, onOrderPaid, onRefund } from "../rewards.server";
import { clubOrderShipped } from "../club-order.server";
import { offerSpin } from "../wheel.server";
import { buyStreakPaid, buyStreakRefund } from "../buy-streak.server";

// Rewards: Shopify tells the app when an order is paid or refunded. Only stores that turned rewards on (and granted
// the order permission) are subscribed, and each event is counted once even if Shopify sends it twice.

const PAID_WITH = `#graphql
query PaidWith($id: ID!) {
  order(id: $id) {
    transactions(first: 50) { gateway formattedGateway kind status amountSet { shopMoney { amount } } }
  }
}`;

/** How much of the order was paid with store credit (cashed-in rewards don't earn points again). */
async function storeCreditUsed(shop, orderId) {
  const { admin } = await unauthenticated.admin(shop);
  const res = await admin.graphql(PAID_WITH, { variables: { id: `gid://shopify/Order/${orderId}` } });
  const body = await res.json();
  const txs = body?.data?.order?.transactions || [];
  return txs
    .filter((t) => /store.?credit/i.test(`${t.gateway} ${t.formattedGateway}`) && t.status === "SUCCESS"
      && (t.kind === "SALE" || t.kind === "CAPTURE"))
    .reduce((s, t) => s + Number(t.amountSet?.shopMoney?.amount || 0), 0);
}

export const action = async ({ request }) => {
  const { shop, topic, payload } = await readWebhook(request, authenticate);
  const normalized = String(topic).replaceAll("/", "_").toUpperCase();

  await guardWebhook(normalized, async () => {
    if (normalized === "ORDERS_PAID") {
      // Ask Shopify how the order was paid (one quick call, no database). If that fails, Shopify retries the webhook.
      // Rewards off or paused (free plan): nothing is asked and nothing is kept.
      const storeCredit = (await activeRewards(shop)) ? await storeCreditUsed(shop, payload.id) : 0;
      const r = await onOrderPaid(shop, payload, { storeCredit });
      if (r?.applied) console.log("[REWARDS] order points", JSON.stringify({ shop, order: payload?.id, points: r.member?.points, storeCredit }));
      const buy = await buyStreakPaid(shop, payload, { storeCredit }); // buy 5 days in a row, get $5
      if (buy?.rewarded) console.log("[BUY STREAK] earned", JSON.stringify({ shop, order: payload?.name, delivered: buy.delivered }));
      const spin = await offerSpin(shop, payload); // a customer's first order ever earns a prize wheel spin
      if (spin) console.log("[WHEEL] spin earned", JSON.stringify({ shop, order: payload?.name }));
    } else if (normalized === "ORDERS_FULFILLED") {
      // only Hellfire Club orders: tell the Club it shipped (tracking too); every other order is ignored
      const r = await clubOrderShipped(payload);
      if (r) console.log("[CLUB ORDER] shipped", JSON.stringify(r));
    } else if (normalized === "REFUNDS_CREATE") {
      const r = await onRefund(shop, payload);
      await buyStreakRefund(shop, payload);
      if (r?.applied) console.log("[REWARDS] refund taken back", JSON.stringify({ shop, order: payload?.order_id }));
    }
  });

  return new Response();
};
