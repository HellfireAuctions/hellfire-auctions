import prisma from "./db.server.js";
import { invoiceBuyer, endShow } from "./action-sale.server.js";
import { releaseStream } from "./stream-control.server.js";
import { applyStrikeLimit } from "./settings.server.js";
import { SELFTEST_SHOP } from "./self-test.server.js";
import { needsInvoice, followUpAction, checkDue, reminderText, isIdle, FINAL_HOURS, FOLLOW_UP_DAYS } from "./drops-followup.js";
import { onDataChanged } from "./live-cache.server.js";

// Live Drops: the background work. Every minute right after claims or a show ending (every thirty minutes otherwise):
//   0. a live show with no activity for an hour ends by itself;
//   1. 30 minutes after a show has ended, every shopper not yet invoiced is emailed their one combined invoice;
//   2. every unpaid invoice is checked for payment, reminded at 24 and 72 hours, and at 96 hours the store owner is
//      emailed and the shopper gets an unpaid strike (strikes count together with auction strikes, and block at the
//      store's limit).

const DAY = 86_400_000;

async function defaultAdmin(shop) {
  const { unauthenticated } = await import("./shopify.server.js");
  return (await unauthenticated.admin(shop)).admin;
}

// What Shopify says about an unpaid invoice (or null if it is gone).
export async function draftInfo(admin, draftId) {
  const json = await (
    await admin.graphql(
      `#graphql
        query DropDraftInfo($id: ID!) {
          draftOrder(id: $id) { status totalPriceSet { shopMoney { amount currencyCode } } }
          shop { name ianaTimezone }
        }`,
      { variables: { id: draftId } },
    )
  ).json();
  const draft = json?.data?.draftOrder;
  if (!draft) return null;
  return { status: draft.status, total: draft.totalPriceSet?.shopMoney?.amount, currency: draft.totalPriceSet?.shopMoney?.currencyCode, shopName: json?.data?.shop?.name, timezone: json?.data?.shop?.ianaTimezone };
}

// A reminder is Shopify's own invoice email sent again with a short note, so it looks like the store's other email.
export async function resendInvoice(admin, draftId, { subject, message }) {
  const json = await (
    await admin.graphql(
      `#graphql
        mutation DropReminder($id: ID!, $email: EmailInput) { draftOrderInvoiceSend(id: $id, email: $email) { userErrors { message } } }`,
      { variables: { id: draftId, email: { subject, customMessage: message } } },
    )
  ).json();
  const errors = json?.data?.draftOrderInvoiceSend?.userErrors || [];
  if (errors.length) throw new Error(errors.map((e) => e.message).join(", "));
}

// An unpaid Live Drops order counts as one strike, the same as an unpaid auction win.
export async function recordDropStrike({ shop, saleId, customerId, db = prisma, now = Date.now() }) {
  await db.actionBuyer.updateMany({ where: { saleId, customerId, struckAt: null }, data: { struckAt: new Date(now) } });
  return applyStrikeLimit(shop, customerId);
}

// 0. Quiet shows end by themselves (and their video channel is shut down).
export async function endIdleShows({ db = prisma, now = Date.now(), end = endShow, release = releaseStream } = {}) {
  const live = await db.actionSale.findMany({ where: { status: "LIVE" }, take: 100 });
  let count = 0;
  for (const sale of live) {
    if (!isIdle(sale, now)) continue;
    try {
      await end({ shop: sale.shop, saleId: sale.id, db });
      await release({ shop: sale.shop, saleId: sale.id, db });
      count += 1;
      console.log("[HELLFIRE LIVE DROPS]", JSON.stringify({ endedBecauseQuiet: sale.id }));
    } catch (error) {
      console.error("[HELLFIRE LIVE DROPS] could not end a quiet show:", sale.id, error?.message || error);
    }
  }
  return count;
}

// 1. Invoices, 30 minutes after a show has ended (never during a show).
export async function autoInvoicePass({ db = prisma, now = Date.now(), getAdmin = defaultAdmin, deps = {} } = {}) {
  const { invoice = invoiceBuyer } = deps;
  const out = { invoiced: 0, failed: 0 };
  const everyone = await db.actionClaim.groupBy({ by: ["saleId", "customerId", "shop"], where: { createdAt: { gte: new Date(now - FOLLOW_UP_DAYS * DAY) } }, _max: { createdAt: true } });
  const groups = everyone.filter((g) => g.shop !== SELFTEST_SHOP); // the robot's pretend store is never invoiced
  if (!groups.length) return out;
  const saleIds = [...new Set(groups.map((g) => g.saleId))];
  const endedAtBy = new Map((await db.actionSale.findMany({ where: { id: { in: saleIds }, status: "ENDED" }, select: { id: true, endedAt: true, updatedAt: true } })).map((s) => [s.id, s.endedAt || s.updatedAt]));
  const buyers = await db.actionBuyer.findMany({ where: { saleId: { in: saleIds } } });
  const known = new Map(buyers.map((b) => [`${b.saleId}:${b.customerId}`, b]));
  const due = groups
    .filter((g) => {
      const b = known.get(`${g.saleId}:${g.customerId}`);
      return needsInvoice({ endedAt: endedAtBy.get(g.saleId), lastClaimAt: g._max.createdAt, invoiceSentAt: b?.invoiceSentAt, invoiceAttemptAt: b?.invoiceAttemptAt }, now);
    })
    .slice(0, 25);
  for (const g of due) {
    try {
      // note the attempt first, so a failing shopper is retried every few minutes and not every minute
      await db.actionBuyer.upsert({
        where: { saleId_customerId: { saleId: g.saleId, customerId: g.customerId } },
        create: { saleId: g.saleId, customerId: g.customerId, shop: g.shop, invoiceAttemptAt: new Date(now) },
        update: { invoiceAttemptAt: new Date(now) },
      });
      const result = await invoice({ shop: g.shop, saleId: g.saleId, customerId: g.customerId, admin: await getAdmin(g.shop), db });
      if (result.ok) out.invoiced += 1;
      else out.failed += 1;
    } catch (error) {
      out.failed += 1;
      console.error("[HELLFIRE LIVE DROPS] automatic invoice failed:", g.saleId, g.customerId, error?.message || error);
    }
  }
  if (out.invoiced) console.log("[HELLFIRE LIVE DROPS]", JSON.stringify({ autoInvoiced: out.invoiced, failed: out.failed }));
  return out;
}

// 2. Payment checks, reminders, and the unpaid strike.
export async function followUpPass({ db = prisma, now = Date.now(), getAdmin = defaultAdmin, deps = {} } = {}) {
  const { status = draftInfo, resend = resendInvoice, strike = recordDropStrike, tell = (args) => import("./notifications.server.js").then((m) => m.notifyMerchantDropUnpaid(args)) } = deps;
  const out = { checked: 0, paid: 0, reminders: 0, strikes: 0 };
  const buyers = await db.actionBuyer.findMany({
    where: { invoiceSentAt: { gte: new Date(now - FOLLOW_UP_DAYS * DAY) }, draftOrderId: { not: null }, paidAt: null },
    orderBy: { invoiceSentAt: "asc" },
    take: 80,
  });
  const admins = new Map();
  for (const b of buyers) {
    if (!checkDue(b, now)) continue;
    const key = { saleId: b.saleId, customerId: b.customerId };
    try {
      if (!admins.has(b.shop)) admins.set(b.shop, await getAdmin(b.shop));
      const admin = admins.get(b.shop);
      const info = await status(admin, b.draftOrderId);
      out.checked += 1;
      if (!info || info.status === "COMPLETED") {
        // paid (or the store deleted the order): nothing more to follow up
        await db.actionBuyer.updateMany({ where: key, data: { paidAt: new Date(now), checkedAt: new Date(now) } });
        if (info) out.paid += 1;
        continue;
      }
      await db.actionBuyer.updateMany({ where: key, data: { checkedAt: new Date(now) } });
      const action = followUpAction(b, now);
      if (!action) continue;
      const sale = await db.actionSale.findFirst({ where: { id: b.saleId }, select: { title: true } });
      const saleTitle = sale?.title || "the live sale";
      if (action === "reminder1" || action === "reminder2") {
        const text = reminderText(action, { saleTitle, total: info.total, currency: info.currency, dueAt: new Date(new Date(b.invoiceSentAt).getTime() + FINAL_HOURS * 3_600_000), timezone: info.timezone });
        await resend(admin, b.draftOrderId, text);
        await db.actionBuyer.updateMany({ where: key, data: action === "reminder1" ? { reminder1At: new Date(now) } : { reminder2At: new Date(now) } });
        out.reminders += 1;
      } else if (action === "final") {
        const result = await strike({ shop: b.shop, saleId: b.saleId, customerId: b.customerId, db, now });
        await tell({ shop: b.shop, saleTitle, total: info.total, currency: info.currency, strikes: result.strikes, blocked: result.blocked });
        await db.actionBuyer.updateMany({ where: key, data: { ownerAlertedAt: new Date(now) } });
        out.strikes += 1;
      }
    } catch (error) {
      console.error("[HELLFIRE LIVE DROPS] payment follow-up failed:", b.saleId, b.customerId, error?.message || error);
    }
  }
  if (out.reminders || out.strikes || out.paid) console.log("[HELLFIRE LIVE DROPS]", JSON.stringify({ followUp: out }));
  return out;
}

// ---- the timer: every minute while a show is live or claims are fresh, every three hours otherwise (so a quiet store lets
// the database sleep). Neon puts the database to sleep after 5 quiet minutes and bills every minute it is awake.
// Every 3 hours when nothing is happening: payment reminders days after a show can wait a little, and any Live Drops
// activity (a show starting, an item opening, a claim, an invoice) switches to the fast timer straight away (below).
export const QUIET_PASS_MS = 180 * 60_000;
let hotUntil = 0;
let lastRun = 0;
let running = false;
export const noteDropActivity = (now = Date.now()) => { hotUntil = now + 40 * 60_000; };

// Any write to a Live Drops table counts as activity, wherever in the app it happens.
const DROP_MODELS = new Set(["LiveSale", "ActionSale", "ActionDrop", "ActionClaim", "ActionBuyer"]);
if (!globalThis.__HF_DROPS_LISTENS__) {
  globalThis.__HF_DROPS_LISTENS__ = true;
  onDataChanged((model) => {
    if (DROP_MODELS.has(model)) noteDropActivity();
  });
}

export async function dropsTick({ now = Date.now(), force = false } = {}) {
  if (running) return;
  if (!force && now > hotUntil && now - lastRun < QUIET_PASS_MS) return;
  running = true;
  lastRun = now;
  try {
    if (await endIdleShows({ now })) noteDropActivity(now); // the 30-minute invoice countdown needs the faster timer
    // While a show is live, stay on the fast timer so a forgotten show is still ended about an hour after it goes quiet.
    else if (await prisma.actionSale.count({ where: { status: "LIVE" } })) noteDropActivity(now);
    await autoInvoicePass({ now });
    await followUpPass({ now });
  } catch (error) {
    console.error("[HELLFIRE LIVE DROPS] background pass failed:", error?.message || error);
  } finally {
    running = false;
  }
}

export function startDropsFollowUp() {
  if (globalThis.__HELLFIRE_DROPS_TIMER__) return;
  globalThis.__HELLFIRE_DROPS_TIMER__ = true;
  setTimeout(() => dropsTick({ force: true }), 3 * 60_000).unref?.();
  setInterval(() => dropsTick(), 60_000).unref?.();
}
