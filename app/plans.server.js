// Hellfire Auctions plans: Spark (free), Blaze ($10/mo), Inferno ($30/mo).
import prisma from "./db.server.js";
import { needsPlanChoice, confirmOnSync } from "./plan-choice.js";

import { BILLING_NAMES, PLANS, HOT_BID_THRESHOLD, TRIAL_DAYS } from "./plans.shared.js";

export { BILLING_NAMES, PLANS, HOT_BID_THRESHOLD, TRIAL_DAYS };

// Stores listed in COMPLIMENTARY_SHOPS (comma-separated) get Inferno for free (e.g. the app owner's own store).
// PLAN_TEST_SHOPS takes a practice store off that list for a while, to see the app the way a paying store does.
const listed = (value, shop) => String(value || "").toLowerCase().split(",").map((s) => s.trim()).includes(String(shop).toLowerCase());
function isComplimentary(shop) {
  if (listed(process.env.PLAN_TEST_SHOPS, shop)) return false;
  return (process.env.COMPLIMENTARY_SHOPS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .includes(String(shop).toLowerCase());
}

export async function getShopPlan(shop) {
  if (isComplimentary(shop)) return PLANS.INFERNO;
  try {
    const row = await prisma.shopPlan.findUnique({ where: { shop } });
    return PLANS[row?.plan] || PLANS.SPARK;
  } catch {
    return PLANS.SPARK;
  }
}

/** The saved plan, but a database problem is an error here instead of quietly looking like the free plan. */
export async function readShopPlan(shop) {
  if (isComplimentary(shop)) return PLANS.INFERNO;
  const row = await prisma.shopPlan.findUnique({ where: { shop } });
  return PLANS[row?.plan] || PLANS.SPARK;
}

// `confirm` marks the plan as chosen by the merchant (a paid plan is active, or Spark was picked on purpose).
// Saving what Shopify says never un-chooses.
export async function setShopPlan(shop, planKey, subscriptionId = null, { confirm = Boolean(subscriptionId) } = {}) {
  const now = new Date();
  await prisma.shopPlan.upsert({
    where: { shop },
    create: { shop, plan: planKey, subscriptionId, planConfirmedAt: confirm ? now : null },
    update: confirm ? { plan: planKey, subscriptionId, planConfirmedAt: now } : { plan: planKey, subscriptionId },
  });
  // Moving to or from the free plan pauses or resumes Rewards (points are kept either way).
  await import("./rewards.server.js").then((m) => m.syncRewardsPause(shop)).catch((e) => console.error("[REWARDS] plan change", e?.message || e));
  await import("./live-carts.server.js").then((m) => m.cartsPlanChanged(shop)).catch((e) => console.error("[carts] plan change", e?.message || e));
}

// Has this store been asked to choose a plan yet? If the table can't be read, the merchant is never blocked.
export async function planNeedsChoice(shop) {
  if (isComplimentary(shop)) return false;
  try {
    const row = await prisma.shopPlan.findUnique({ where: { shop } });
    return needsPlanChoice({ complimentary: false, row });
  } catch {
    return false;
  }
}

export function planKeyFromBillingName(name) {
  if (name === BILLING_NAMES.INFERNO) return "INFERNO";
  if (name === BILLING_NAMES.BLAZE) return "BLAZE";
  return "SPARK";
}

// Development stores get free test charges; real stores are billed for real.
const reportedPlans = new Set();
export async function isDevelopmentStore(admin) {
  try {
    const response = await admin.graphql(`#graphql
      query StorePlan { shop { myshopifyDomain plan { partnerDevelopment displayName } } }`);
    const json = await response.json();
    const shop = json?.data?.shop;
    const isDev = Boolean(shop?.plan?.partnerDevelopment);
    // Shopify's own review stores are not always flagged as development stores. Note what they report, once per store.
    if (!isDev && shop?.myshopifyDomain && !reportedPlans.has(shop.myshopifyDomain)) {
      reportedPlans.add(shop.myshopifyDomain);
      console.log("[plan] not treated as a development store:", shop.myshopifyDomain, JSON.stringify(shop.plan || null));
    }
    return isDev;
  } catch {
    return false;
  }
}

// Asks Shopify which plan is really active and saves it (Shopify is the source of truth).
import { pickActiveSubscription } from "./plan-pick.js";
export { markSubscriptionCancelled } from "./plan-pick.js";

// Right after a merchant approves a charge, Shopify's list of active subscriptions can lag behind. Ask about that exact charge.
async function findApprovedCharge(admin, shop, chargeId) {
  try {
    const id = String(chargeId).startsWith("gid://") ? String(chargeId) : "gid://shopify/AppSubscription/" + String(chargeId);
    const response = await admin.graphql(
      `#graphql
        query ApprovedCharge($id: ID!) { node(id: $id) { ... on AppSubscription { id name status test } } }`,
      { variables: { id } },
    );
    const node = (await response.json())?.data?.node;
    if (!node || ![BILLING_NAMES.BLAZE, BILLING_NAMES.INFERNO].includes(node.name)) return null;
    return pickActiveSubscription([node], { shop, chargeId });
  } catch (error) {
    console.error("[plans] could not confirm the approved charge:", error?.message || error);
    return null;
  }
}

export async function syncShopPlan({ billing, admin, shop, chargeId = null }) {
  const isTest = await isDevelopmentStore(admin);
  if (isComplimentary(shop)) {
    return { plan: PLANS.INFERNO, isTest, subscription: null, complimentary: true };
  }
  const { appSubscriptions } = await billing.check({
    plans: [BILLING_NAMES.BLAZE, BILLING_NAMES.INFERNO],
    isTest,
  });
  let active = pickActiveSubscription(appSubscriptions, { shop, chargeId });
  if (!active && chargeId) active = await findApprovedCharge(admin, shop, chargeId);
  const key = active ? planKeyFromBillingName(active.name) : "SPARK";
  await setShopPlan(shop, key, active?.id || null, { confirm: confirmOnSync(active) });
  return { plan: PLANS[key], isTest, subscription: active, complimentary: false };
}

export function monthStart(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export async function auctionsCreatedThisMonth(shop) {
  const rows = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS n FROM "Auction"
    WHERE "shop" = ${shop}
      AND "createdAt" >= ${monthStart()}
      AND "isTest" = false`;
  return Number(rows?.[0]?.n || 0);
}

export async function canCreateAuction(shop) {
  const plan = await getShopPlan(shop);
  const used = await auctionsCreatedThisMonth(shop);
  return {
    allowed: used < plan.monthlyLimit,
    used,
    limit: plan.monthlyLimit,
    plan,
  };
}
