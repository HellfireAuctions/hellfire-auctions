import test from "node:test";
import assert from "node:assert/strict";
import { missingScopes, subscribeRewards, unsubscribeRewards } from "../app/rewards-shopify.server.js";

process.env.SHOPIFY_APP_URL = "https://app.example.com/";

test("rewards only shows for listed stores while being tried out", async () => {
  const { rewardsAllowed } = await import("../app/rewards-shopify.server.js");
  delete process.env.REWARDS_SHOPS;
  assert.equal(rewardsAllowed("x.myshopify.com"), false);
  process.env.REWARDS_SHOPS = "hellfire-auctions-dev.myshopify.com, other.myshopify.com";
  assert.equal(rewardsAllowed("hellfire-auctions-dev.myshopify.com"), true);
  assert.equal(rewardsAllowed("onlyultrafrags.myshopify.com"), false);
  process.env.REWARDS_SHOPS = "all";
  assert.equal(rewardsAllowed("anyone.myshopify.com"), true);
  delete process.env.REWARDS_SHOPS;
});

test("missing permissions", () => {
  assert.deepEqual(missingScopes("write_products,read_customers"), ["read_orders", "write_store_credit_account_transactions"]);
  assert.deepEqual(missingScopes("write_orders,write_store_credit_account_transactions"), []);
  assert.deepEqual(missingScopes(""), ["read_orders", "write_store_credit_account_transactions"]);
});

function fakeAdmin(existing) {
  const calls = [];
  return {
    calls,
    graphql: async (q, { variables }) => {
      calls.push({ q: q.includes("webhookSubscriptionCreate") ? "create" : q.includes("Delete") ? "delete" : "list", variables });
      if (q.includes("webhookSubscriptions(")) return { json: async () => ({ data: { webhookSubscriptions: { nodes: existing } } }) };
      if (q.includes("webhookSubscriptionCreate")) return { json: async () => ({ data: { webhookSubscriptionCreate: { userErrors: [] } } }) };
      return { json: async () => ({ data: { webhookSubscriptionDelete: { userErrors: [] } } }) };
    },
  };
}

test("subscribes all three topics once, to our own address", async () => {
  const a = fakeAdmin([]);
  const r = await subscribeRewards(a);
  assert.equal(r.ok, true);
  const creates = a.calls.filter((c) => c.q === "create");
  assert.deepEqual(creates.map((c) => c.variables.topic), ["ORDERS_PAID", "REFUNDS_CREATE", "ORDERS_FULFILLED"]);
  assert.equal(creates[0].variables.sub.uri, "https://app.example.com/webhooks/rewards");
});

test("no duplicates when already subscribed; other apps' hooks ignored", async () => {
  const a = fakeAdmin([
    { id: "1", topic: "ORDERS_PAID", uri: "https://app.example.com/webhooks/rewards" },
    { id: "2", topic: "REFUNDS_CREATE", uri: "https://someone-else.com/hook" },
  ]);
  await subscribeRewards(a);
  assert.deepEqual(a.calls.filter((c) => c.q === "create").map((c) => c.variables.topic), ["REFUNDS_CREATE", "ORDERS_FULFILLED"]);
  const b = fakeAdmin([
    { id: "1", topic: "ORDERS_PAID", uri: "https://app.example.com/webhooks/rewards" },
    { id: "2", topic: "REFUNDS_CREATE", uri: "https://someone-else.com/hook" },
  ]);
  await unsubscribeRewards(b);
  assert.deepEqual(b.calls.filter((c) => c.q === "delete").map((c) => c.variables.id), ["1"]);
});
