// Rewards: the Shopify side of turning rewards on or off for one store.
// The order permission (read_orders) and the store credit permission are OPTIONAL: only a store that turns rewards on
// is asked for them, and only that store is subscribed to order/refund notifications. Every other store is untouched.

export const REWARDS_SCOPES = ["read_orders", "write_store_credit_account_transactions"];

/**
 * While rewards is being tried out, only the stores listed in REWARDS_SHOPS (comma-separated, e.g. the practice store)
 * see it at all. Set REWARDS_SHOPS=all to release it to every store.
 */
export function rewardsAllowed(shop) {
  const list = String(process.env.REWARDS_SHOPS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes("all") || list.includes(String(shop || "").toLowerCase());
}
// ORDERS_FULFILLED: a Hellfire Club order fulfilled in Shopify (label bought) tells the Club it shipped; the Club gives the points then.
const TOPICS = ["ORDERS_PAID", "REFUNDS_CREATE", "ORDERS_FULFILLED"];

function callbackUrl() {
  return `${String(process.env.SHOPIFY_APP_URL || "").replace(/\/$/, "")}/webhooks/rewards`;
}

/** Which of the rewards permissions this store has granted (from the saved session's scope list). */
export function missingScopes(sessionScope) {
  const have = new Set(String(sessionScope || "").split(",").map((s) => s.trim()).filter(Boolean));
  // write_x implies read_x
  return REWARDS_SCOPES.filter((s) => !have.has(s) && !(s.startsWith("read_") && have.has("write_" + s.slice(5))));
}

const LIST = `#graphql
query Hooks($topics: [WebhookSubscriptionTopic!]) {
  webhookSubscriptions(first: 50, topics: $topics) { nodes { id topic uri } }
}`;
const CREATE = `#graphql
mutation Hook($topic: WebhookSubscriptionTopic!, $sub: WebhookSubscriptionInput!) {
  webhookSubscriptionCreate(topic: $topic, webhookSubscription: $sub) {
    webhookSubscription { id topic }
    userErrors { field message }
  }
}`;
const DELETE = `#graphql
mutation Unhook($id: ID!) { webhookSubscriptionDelete(id: $id) { deletedWebhookSubscriptionId userErrors { message } } }`;

async function gql(admin, query, variables) {
  const res = await admin.graphql(query, { variables });
  const body = await res.json();
  if (body.errors?.length) throw new Error(body.errors.map((e) => e.message).join("; "));
  return body.data;
}

async function ours(admin) {
  const data = await gql(admin, LIST, { topics: TOPICS });
  const url = callbackUrl();
  return (data?.webhookSubscriptions?.nodes || []).filter((n) => n.uri === url);
}

/** Subscribe this store to paid-order and refund notifications (safe to call again: no duplicates). */
export async function subscribeRewards(admin) {
  const existing = new Set((await ours(admin)).map((n) => n.topic));
  const errors = [];
  for (const topic of TOPICS) {
    if (existing.has(topic)) continue;
    const d = await gql(admin, CREATE, { topic, sub: { uri: callbackUrl() } });
    errors.push(...(d?.webhookSubscriptionCreate?.userErrors || []).map((e) => `${topic}: ${e.message}`));
  }
  return { ok: errors.length === 0, errors };
}

// The prize wheel listens for paid orders at its own address, so it works with or without Rewards.
const wheelUrl = () => callbackUrl().replace(/rewards$/, "wheel");
const wheelHooks = async (admin) => ((await gql(admin, LIST, { topics: ["ORDERS_PAID"] }))?.webhookSubscriptions?.nodes || []).filter((n) => n.uri === wheelUrl());
export async function subscribeWheel(admin) {
  if ((await wheelHooks(admin)).length) return { ok: true, errors: [] };
  const d = await gql(admin, CREATE, { topic: "ORDERS_PAID", sub: { uri: wheelUrl() } });
  const errors = (d?.webhookSubscriptionCreate?.userErrors || []).map((e) => e.message);
  return { ok: errors.length === 0, errors };
}
export async function unsubscribeWheel(admin) {
  for (const n of await wheelHooks(admin)) await gql(admin, DELETE, { id: n.id });
}

/** Rewards turned off: stop receiving this store's orders at all. */
export async function unsubscribeRewards(admin) {
  for (const n of await ours(admin)) await gql(admin, DELETE, { id: n.id });
}
