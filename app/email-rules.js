// Every email costs part of one shared allowance (Resend: 100 a day, 3,000 a month on the free plan), so stores get only
// the ones somebody needs: you won, you owe, you were outbid, your prize, something is broken. Everything else shows in
// the app. The app owner's own stores keep every email. EMAIL_FULL_SHOPS replaces that list.
const OWN = "onlyultrafrags.myshopify.com,777518-34.myshopify.com";
export const leanEmails = (shop, env = process.env) =>
  !String(env.EMAIL_FULL_SHOPS || OWN).toLowerCase().split(",").map((s) => s.trim()).includes(String(shop || "").toLowerCase());

// Not sent to other stores at all: nothing to do, or already on the screen.
const EXTRA = new Set(["RESERVE_NOT_MET", "MERCHANT_TEST_ENDED", "MERCHANT_AUTO_OFFER", "MERCHANT_SETTLE_FAIL_FIRST", "PAY_REMINDER_D1", "REWARDS_TIER"]);
// These two are still promised on the App Store page (Blaze plan). They stop once the page no longer mentions them: EMAIL_LISTING_UPDATED=1.
const PROMISED = new Set(["LOST", "MERCHANT_ENDED"]);
export function emailWanted(shop, type, env = process.env) {
  if (!leanEmails(shop, env)) return true;
  if (EXTRA.has(type)) return false;
  return !(PROMISED.has(type) && env.EMAIL_LISTING_UPDATED === "1");
}

// ---------- the allowance ----------
// Resend says how much is used with every email it sends (the Hellfire Club's emails count too). Optional emails stop at
// 60% of the day or 80% of the month, and at 25 a day for one store, so winners and invoices always have room.
const STORE_A_DAY = 25;
export function emailBudget(env = process.env) {
  let day = "", used = 0, month = 0, monthOf = "", daily = true, stores = new Map();
  const roll = (now) => {
    const d = new Date(now).toISOString().slice(0, 10);
    if (d !== day) { day = d; used = 0; stores = new Map(); }
    if (d.slice(0, 7) !== monthOf) { monthOf = d.slice(0, 7); month = 0; }
  };
  const count = (v) => (v != null && String(v).trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
  return {
    room(shop, now = Date.now()) {
      roll(now);
      if (daily && used >= Number(env.EMAIL_DAILY_LIMIT || 100) * 0.6) return false;
      if (month >= Number(env.EMAIL_MONTHLY_LIMIT || 3000) * 0.8) return false;
      return !leanEmails(shop, env) || (stores.get(shop) || 0) < STORE_A_DAY;
    },
    sent(headers, shop = null, now = Date.now()) {
      roll(now);
      const d = count(headers?.get?.("x-resend-daily-quota")), m = count(headers?.get?.("x-resend-monthly-quota"));
      if (m != null) daily = d != null; // a paid plan has no daily limit and doesn't send that number
      used = d ?? used + 1;
      month = m ?? month + 1;
      if (shop) stores.set(shop, (stores.get(shop) || 0) + 1);
    },
  };
}
