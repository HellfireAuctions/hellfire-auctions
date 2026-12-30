import { authenticate } from "../shopify.server";
import { guardWebhook, readWebhook } from "../webhook-guard.server";
import { offerStoreSpin } from "../store-wheel.server";

// orders/paid, only for stores that turned the prize wheel on (it is subscribed then). A customer's first order earns a spin.
export const action = async ({ request }) => {
  const { shop, topic, payload } = await readWebhook(request, authenticate);
  const name = String(topic).replaceAll("/", "_").toUpperCase();
  await guardWebhook(name, async () => {
    if (name !== "ORDERS_PAID") return;
    const spin = await offerStoreSpin(shop, payload);
    if (spin) console.log("[WHEEL] store spin earned", JSON.stringify({ shop, order: payload?.name }));
  });
  return new Response();
};
