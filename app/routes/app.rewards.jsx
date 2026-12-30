import { useEffect, useState } from "react";
import { Form, useActionData, useLoaderData, useNavigation, useSubmit } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { getProgram, saveProgram, manualAdjust, ownerSetBirthday, rewardsPaid, shortMoney, syncRewardsPause } from "../rewards.server";
import { formatMoney, shopCurrency } from "../currency.server";
import { normalizeTiers, tierFor, spendCalculator, tierProgress, normalizeEvent, startingProgram, moneyScale, REFERRAL_MIN_ORDER } from "../rewards-core";
import { getWheel, recentSpins, saveWheel, wheelShop, WHEEL_SCOPES } from "../wheel.server";
import { PRIZES, prizeOf, slices } from "../wheel-core";
import { buyStreakShop, getBuyStreak, recentBuyStreaks, saveBuyStreak } from "../buy-streak.server";
import { REWARDS_SCOPES, rewardsAllowed, subscribeRewards, unsubscribeRewards } from "../rewards-shopify.server";

const MAX_TIERS = 8;

// Rewards settings. Off until the owner turns it on. Turning it on asks Shopify (once) for the two extra permissions
// rewards needs; nothing is asked of stores that never use rewards.

async function grantedScopes(admin) {
  const res = await admin.graphql(`#graphql
    query { currentAppInstallation { accessScopes { handle } } }`);
  const body = await res.json();
  return (body?.data?.currentAppInstallation?.accessScopes || []).map((s) => s.handle);
}

function missing(granted, wanted = REWARDS_SCOPES) {
  const have = new Set(granted);
  return wanted.filter((s) => !have.has(s) && !(s.startsWith("read_") && have.has("write_" + s.slice(5))));
}

/** The store's saved numbers, or a new store's starting numbers in its own money. */
async function programFor(shop, currency) {
  const program = await getProgram(shop);
  return program.exists ? program : { ...program, ...startingProgram(currency) };
}

export const loader = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  if (!rewardsAllowed(shop)) throw new Response("Not found", { status: 404 });
  const currency = await shopCurrency(shop);
  // Rewards comes with the paid plans. A store that went back to the free plan sees that everyone's points are kept.
  if (!(await rewardsPaid(shop))) return { locked: true, memberCount: await prisma.rewardsMember.count({ where: { shop } }) };
  const [program, granted, members] = await Promise.all([
    programFor(shop, currency),
    grantedScopes(admin).catch(() => []),
    prisma.rewardsMember.findMany({ where: { shop }, orderBy: { lifetimeSpend: "desc" }, take: 10,
      select: { name: true, email: true, points: true, lifetimePoints: true, lifetimeSpend: true, tierBonus: true, tier: true } }),
  ]);
  const memberCount = await prisma.rewardsMember.count({ where: { shop } });
  // Paid again but still marked as paused (the plan changed some other way): start it properly.
  if (program.enabled && program.pausedAt) await syncRewardsPause(shop).catch((e) => console.error("[REWARDS] resume", e?.message || e));
  // Dollars cashed in, as they were at the time (older entries without a saved amount use the current rate).
  const redeems = await prisma.rewardsLedger.findMany({ where: { shop, kind: "redeem" }, select: { delta: true, amount: true } }).catch(() => []);
  const redeemedDollars = Math.floor(redeems.reduce((s, r) => s + (r.amount ?? Math.abs(r.delta) / program.pointsPerCredit), 0));
  // Tier names can be renamed at any time, so show each member's tier from the current tiers, not the stored name.
  const shown = members.map((m) => ({ ...m, tier: tierFor(tierProgress(m.lifetimeSpend, m.tierBonus, program), program.tiers).tier.name }));
  // The first-order prize wheel (the owner's own store only)
  const wheel = wheelShop(shop)
    ? await Promise.all([getWheel(shop), recentSpins(shop)]).then(([w, spins]) => ({
        ...w, need: missing(granted, WHEEL_SCOPES), scopes: WHEEL_SCOPES,
        spins: spins.map((s) => ({ id: s.id, order: s.orderName, orderId: s.orderId.split("/").pop(), name: s.name, prize: s.prize ? prizeOf(s.prize)?.win || s.prize : null, delivered: s.delivered, at: s.createdAt })),
      })).catch((e) => { console.error("[WHEEL] settings", e?.message || e); return null; })
    : null;
  // Buy 5 days in a row, get $5 (the owner's own store only)
  const buy = buyStreakShop(shop)
    ? await Promise.all([getBuyStreak(shop), recentBuyStreaks(shop)]).then(async ([rule, rows]) => {
        const people = await prisma.rewardsMember.findMany({ where: { shop, customerId: { in: rows.map((r) => r.customerId) } }, select: { customerId: true, name: true, email: true } });
        const who = Object.fromEntries(people.map((p) => [p.customerId, p.name || p.email]));
        return { ...rule, recent: rows.map((r) => ({ id: r.id, name: who[r.customerId] || "Customer", customer: r.customerId.split("/").pop(), day: r.orderId, amount: r.amount, byHand: /by hand/.test(r.note || "") })) };
      }).catch((e) => { console.error("[BUY STREAK] settings", e?.message || e); return null; })
    : null;
  const minReferral = REFERRAL_MIN_ORDER * moneyScale(currency);
  return {
    currency, words: { one: shortMoney(1, currency), five: shortMoney(5, currency), sign: shortMoney(1, currency).replace(/[\d\s]/g, ""), minReferral: shortMoney(minReferral, currency) },
    buy, wheel, shop, program, missing: missing(granted), members: shown, memberCount, scopes: REWARDS_SCOPES,
    redeemedDollars,
    // The Hellfire Club (the owner's own Cash App sales) sends its paid orders to one store's rewards.
    clubShop: String(process.env.CLUB_SHOP || "onlyultrafrags.myshopify.com").toLowerCase() === session.shop.toLowerCase(),
    // Club orders cancelled in the Club cancel their $0 Shopify order too, once the owner allows it (write_orders)
    clubCancel: granted.includes("write_orders"),
  };
};

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  if (!rewardsAllowed(shop)) throw new Response("Not found", { status: 404 });
  const form = await request.formData();
  const intent = String(form.get("intent") || "");
  if (!(await rewardsPaid(shop))) return { error: "Rewards is part of the Blaze and Inferno plans." };
  const currency = await shopCurrency(shop);
  const program = await programFor(shop, currency);

  if (intent === "enable") {
    const need = missing(await grantedScopes(admin));
    if (need.length) return { error: "Shopify hasn't given the permissions yet. Press Turn on and approve them." };
    const hooked = await subscribeRewards(admin);
    if (!hooked.ok) return { error: "Couldn't connect to your orders: " + hooked.errors.join("; ") };
    await saveProgram(shop, { ...program, enabled: true });
    await syncRewardsPause(shop);
    return { message: "Rewards are on. Customers earn points on every paid order from now on." };
  }

  if (intent === "disable") {
    await unsubscribeRewards(admin).catch(() => {});
    await saveProgram(shop, { ...program, enabled: false });
    await syncRewardsPause(shop);
    return { message: "Rewards are off. Customers keep the points they have; nothing new is earned until you turn it back on." };
  }

  if (intent === "adjust") {
    const r = await manualAdjust(shop, admin, {
      email: form.get("email"), points: form.get("points"), purchase: form.get("purchase"), note: form.get("note"),
    });
    if (!r.ok) return { error: r.error };
    const parts = [];
    if (r.spent) parts.push(`recorded a ${formatMoney(r.spent, currency)} purchase (+${r.earned.toLocaleString()} points)`);
    if (r.added) parts.push(`${r.added > 0 ? "added" : "removed"} ${Math.abs(r.added).toLocaleString()} points`);
    return { message: `Done: ${parts.join(" and ")} for ${r.who}. New balance: ${r.balance.toLocaleString()} points.` };
  }

  if (intent === "event" || intent === "event-clear") {
    const ev = intent === "event-clear" ? null : {
      name: form.get("eventName"), multiplier: form.get("eventMultiplier"),
      start: form.get("eventStart"), end: form.get("eventEnd"),
    };
    if (ev && !normalizeEvent({ event: ev })) {
      return { error: "Check the event: it needs a start, an end after the start, and more than 1x points." };
    }
    await saveProgram(shop, { ...program, event: ev });
    return { message: ev ? "Double-points event saved." : "Double-points event removed." };
  }

  if (intent === "birthday") {
    const r = await ownerSetBirthday(shop, admin, { email: form.get("email"), month: form.get("month"), day: form.get("day") });
    if (!r.ok) return { error: r.error };
    const fmt = (b) => new Date(`2000-${b}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
    return { message: `Birthday for ${r.who} set to ${fmt(r.birthday)}${r.before ? ` (was ${fmt(r.before)})` : ""}. The bonus still pays at most once a year.` };
  }

  if (intent === "buy" && buyStreakShop(shop)) {
    const now = await getBuyStreak(shop);
    const flip = form.get("buyEnabled");
    await saveBuyStreak(shop, flip == null ? { enabled: now.enabled, days: form.get("buyDays"), minSpend: form.get("buyMin"), credit: form.get("buyCredit") } : { ...now, enabled: flip === "1" });
    return { message: flip == null ? "Buying streak saved." : flip === "1" ? "The buying streak is on." : "The buying streak is off. Credit customers already earned stays theirs." };
  }

  if (intent === "wheel" && wheelShop(shop)) {
    const now = await getWheel(shop);
    const want = form.get("wheelEnabled");
    const enabled = want == null ? now.enabled : want === "1";
    if (enabled && !now.enabled && missing(await grantedScopes(admin), WHEEL_SCOPES).length) return { error: "Shopify hasn't given the permissions yet. Press Turn on the wheel and approve them." };
    const typed = form.get("wheel_points") != null;
    await saveWheel(shop, {
      enabled, odds: typed ? Object.fromEntries(PRIZES.map((p) => [p.key, form.get("wheel_" + p.key)])) : now.odds,
      minOrder: typed ? form.get("wheelMin") : now.minOrder,
    });
    return { message: enabled !== now.enabled ? (enabled ? "The prize wheel is on. Every new customer's first paid order earns a spin from now on." : "The prize wheel is off. Spins already earned still work.") : "Wheel saved." };
  }

  if (intent === "save") {
    const num = (k) => form.get(k);
    const keys = String(form.get("tierKeys") || "").split(",").filter((k) => /^\d+$/.test(k)).slice(0, MAX_TIERS);
    const tiers = keys.map((i) => ({
      name: form.get(`tier${i}Name`), minSpend: form.get(`tier${i}Min`),
      multiplier: form.get(`tier${i}Mult`), perk: form.get(`tier${i}Perk`),
    })).filter((t) => String(t.name || "").trim());
    await saveProgram(shop, {
      ...program,
      pointsPerDollar: num("pointsPerDollar"), pointsPerCredit: num("pointsPerCredit"),
      winBonus: num("winBonus"), streakBonus: num("streakBonus"), streakWeeks: num("streakWeeks"),
      expiryMonths: num("expiryMonths"), tiers: normalizeTiers(tiers),
      signupBonus: num("signupBonus"), birthdayBonus: num("birthdayBonus"),
      referralBonus: num("referralBonus"), friendBonus: num("friendBonus"), shareBonus: num("shareBonus"),
      ...(form.get("clubMultiplier") != null ? { clubMultiplier: num("clubMultiplier") } : {}),
    });
    return { message: "Saved." };
  }
  return { error: "Unknown action." };
};

const box = { border: "1px solid #e3e3e3", borderRadius: 12, padding: 16, background: "#fff", display: "grid", gap: 12 };

function BuySection({ buy, shop, busy, rewardsOn }) {
  const submit = useSubmit();
  const on = buy.enabled && rewardsOn;
  return (
    <s-section heading={on ? "Buying streak is ON" : "Buying streak is off"}>
      <s-paragraph>
        Customers who spend at least ${buy.minSpend} a day, {buy.days} days in a row, get ${buy.credit} in store credit by itself,
        once a month. Shipping, tax, gift cards and anything paid with store credit don't count. Days run midnight to midnight Eastern.
      </s-paragraph>
      <div style={{ margin: "10px 0" }}>
        <s-button variant={buy.enabled ? undefined : "primary"} disabled={busy || undefined} onClick={() => submit({ intent: "buy", buyEnabled: buy.enabled ? "0" : "1" }, { method: "post" })}>
          {buy.enabled ? "Turn the buying streak off" : "Turn on the buying streak"}
        </s-button>
      </div>
      <Form method="post" style={{ display: "grid", gap: 12, maxWidth: 720 }}>
        <input type="hidden" name="intent" value="buy" />
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
          <s-number-field label="Days in a row" name="buyDays" min="2" max="14" value={String(buy.days)} />
          <s-number-field label="Smallest amount each day" name="buyMin" min="0.01" step="0.01" prefix="$" value={String(buy.minSpend)} />
          <s-number-field label="Store credit they get" name="buyCredit" min="1" max="500" step="0.01" prefix="$" value={String(buy.credit)} />
        </div>
        <div><s-button type="submit" disabled={busy || undefined}>Save the buying streak</s-button></div>
      </Form>
      {buy.recent.length ? (
        <div style={{ marginTop: 16, display: "grid", gap: 6 }}>
          <s-heading>Who earned it</s-heading>
          {buy.recent.map((r) => (
            <div key={r.id} style={{ fontSize: 14 }}>
              <a href={`https://admin.shopify.com/store/${shop.replace(".myshopify.com", "")}/customers/${r.customer}`} target="_blank" rel="noreferrer">{r.name}</a>
              {" "}${Number(r.amount || 0).toFixed(2)} on {r.day}{r.byHand ? " (needs you: add it by hand)" : ""}
            </div>
          ))}
        </div>
      ) : null}
    </s-section>
  );
}

function WheelSection({ wheel, shop, busy, rewardsOn }) {
  const submit = useSubmit();
  const [msg, setMsg] = useState(null);
  const list = slices(wheel.odds);
  const chance = (key) => { const s = list.find((x) => x.key === key); return s ? `Wins ${(s.chance * 100).toFixed(1).replace(/\.0$/, "")} out of 100 spins` : "Not on the wheel"; };
  async function turnOn() {
    setMsg(null);
    if (wheel.need.length) {
      try {
        // eslint-disable-next-line no-undef
        const res = await shopify.scopes.request(wheel.scopes);
        if (res?.result !== "granted-all") return setMsg("The wheel needs both permissions to hand out prizes. Nothing was changed.");
      } catch (e) {
        return setMsg("Shopify couldn't show the permission request: " + (e?.message || e));
      }
    }
    submit({ intent: "wheel", wheelEnabled: "1" }, { method: "post" });
  }
  return (
    <s-section heading={wheel.enabled ? "First-order prize wheel is ON" : "First-order prize wheel is off"}>
      <s-paragraph>
        A new customer's first paid order earns one spin. They get the link by email and in their Rewards panel. Points,
        credit and discount codes are given automatically. For a coral, the order gets a note and a WHEEL tag, and you get an email.
      </s-paragraph>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0" }}>
        {wheel.enabled
          ? <s-button onClick={() => submit({ intent: "wheel", wheelEnabled: "0" }, { method: "post" })} disabled={busy || undefined}>Turn the wheel off</s-button>
          : <s-button variant="primary" onClick={turnOn} disabled={busy || !rewardsOn || undefined}>Turn on the wheel</s-button>}
        <s-button href={`https://${shop}/apps/hellfire-auctions/spin?demo=1`} target="_blank">Try a practice spin</s-button>
      </div>
      {msg ? <s-paragraph>{msg}</s-paragraph> : null}
      <Form method="post" style={{ display: "grid", gap: 12, maxWidth: 720 }}>
        <input type="hidden" name="intent" value="wheel" />
        <s-paragraph>Bigger number, bigger slice, wins more often. 0 takes a prize off the wheel.</s-paragraph>
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
          {PRIZES.map((p) => (
            <s-number-field key={p.key} label={p.key === "grand" ? "Euphyllia (grand prize)" : p.label} name={"wheel_" + p.key} min="0" max="1000" step="0.1" value={String(wheel.odds[p.key])} details={chance(p.key)} />
          ))}
          <s-number-field label="Smallest order that earns a spin" name="wheelMin" min="0" step="0.01" prefix="$" value={String(wheel.minOrder)} details="0 = any paid order" />
        </div>
        <div><s-button type="submit" disabled={busy || undefined}>Save the wheel</s-button></div>
      </Form>
      {wheel.spins.length ? (
        <div style={{ marginTop: 16, display: "grid", gap: 6 }}>
          <s-heading>Latest spins</s-heading>
          {wheel.spins.map((s) => (
            <div key={s.id} style={{ fontSize: 14 }}>
              <a href={`https://admin.shopify.com/store/${shop.replace(".myshopify.com", "")}/orders/${s.orderId}`} target="_blank" rel="noreferrer">{s.order || "Order"}</a>
              {" "}{s.name || "Customer"}: {s.prize ? s.prize : "hasn't spun yet"}{s.prize && !s.delivered ? " (needs you: add it by hand)" : ""}
            </div>
          ))}
        </div>
      ) : null}
    </s-section>
  );
}

/** The free plan: what Rewards is, where to get it, and (for a store that had it) that nobody's points are lost. */
function Locked({ memberCount }) {
  return (
    <s-page heading="Rewards">
      <s-section heading="Rewards comes with Blaze and Inferno">
        <div style={{ display: "grid", gap: 12 }}>
          {memberCount ? (
            <s-paragraph>
              <strong>Rewards is paused.</strong> The points of your {memberCount} member{memberCount === 1 ? "" : "s"} are saved, and none of them expire while it's paused.
              Everything comes back when you move to a paid plan.
            </s-paragraph>
          ) : null}
          <s-paragraph>
            Customers earn points on every paid order (shop items and auction wins), get bonuses for winning and for
            bidding every week, and turn points into real store credit. It takes on your theme's look automatically.
          </s-paragraph>
          <s-paragraph>Blaze is $10 a month. New paid plans start with a 7-day free trial.</s-paragraph>
          <div><s-button variant="primary" href="/app/plans">See plans</s-button></div>
        </div>
      </s-section>
    </s-page>
  );
}

export default function RewardsRoute() {
  const data = useLoaderData();
  return data.locked ? <Locked memberCount={data.memberCount} /> : <Rewards />;
}

function Rewards() {
  const { currency, words, buy, wheel, shop, program, missing: need, members, memberCount, redeemedDollars, scopes, clubShop, clubCancel } = useLoaderData();
  const cash = (v) => new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).format(Number(v || 0));
  const amount = (v) => new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol", minimumFractionDigits: 0 }).format(Number(v || 0));
  const [cancelAsk, setCancelAsk] = useState(null);
  async function allowClubCancel() {
    setCancelAsk("asking");
    try {
      // eslint-disable-next-line no-undef
      const res = await shopify.scopes.request(["write_orders"]);
      setCancelAsk(res?.result === "granted-all" ? "granted" : "Not allowed. Nothing was changed.");
    } catch (e) {
      setCancelAsk("Shopify couldn't show the permission request: " + (e?.message || e));
    }
  }
  const result = useActionData();
  const nav = useNavigation();
  const submit = useSubmit();
  const busy = nav.state !== "idle";
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState(null);

  async function turnOn() {
    setAskError(null);
    if (need.length) {
      setAsking(true);
      try {
        // eslint-disable-next-line no-undef
        const res = await shopify.scopes.request(scopes);
        if (res?.result !== "granted-all") {
          setAskError("Rewards need both permissions to work. Nothing was changed.");
          return;
        }
      } catch (e) {
        setAskError("Shopify couldn't show the permission request: " + (e?.message || e));
        return;
      } finally {
        setAsking(false);
      }
    }
    submit({ intent: "enable" }, { method: "post" });
  }

  // Each tier row gets a stable key so typing in one row survives adding or removing another.
  const [rows, setRows] = useState(() => program.tiers.map((tier, i) => ({ key: i, ...tier })));
  const [nextKey, setNextKey] = useState(program.tiers.length);
  // After a save, show the tiers as stored (sorted by starting points).
  const savedTiers = JSON.stringify(program.tiers);
  useEffect(() => {
    const list = JSON.parse(savedTiers);
    setRows(list.map((tier, i) => ({ key: i, ...tier })));
    setNextKey(list.length);
  }, [savedTiers]);
  function addTier() {
    if (rows.length >= MAX_TIERS) return;
    const last = rows[rows.length - 1];
    setRows([...rows, { key: nextKey, name: "", minSpend: (Number(last?.minSpend) || 0) + 5000, multiplier: 1, perk: "" }]);
    setNextKey(nextKey + 1);
  }
  function removeTier(key) {
    if (rows.length <= 1) return;
    setRows(rows.filter((r) => r.key !== key));
  }

  // Double-points event: times are picked in the owner's own time zone and sent as exact moments.
  const toLocal = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  // Filled in after the page loads, so dates use the owner's browser time zone (not the server's).
  const [evStart, setEvStart] = useState("");
  const [evEnd, setEvEnd] = useState("");
  const [mounted, setMounted] = useState(false);
  const evKey = `${program.event?.start || ""}|${program.event?.end || ""}`;
  useEffect(() => {
    const [s, e] = evKey.split("|");
    setEvStart(toLocal(s));
    setEvEnd(toLocal(e));
    setMounted(true);
  }, [evKey]);
  const asIso = (local) => (local ? new Date(local).toISOString() : "");
  const evState = (() => {
    const e = program.event;
    if (!e) return "No event set.";
    if (!mounted) return "";
    const now = Date.now();
    const when = (iso) => new Date(iso).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    if (now >= new Date(e.end).getTime()) return `"${e.name}" (${e.multiplier}x) ended ${when(e.end)}.`;
    if (now >= new Date(e.start).getTime()) return `LIVE NOW: "${e.name}", ${e.multiplier}x points until ${when(e.end)}.`;
    return `Coming up: "${e.name}", ${e.multiplier}x points from ${when(e.start)} to ${when(e.end)}.`;
  })();

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(null);
  async function downloadMembers() {
    setExporting(true);
    setExportError(null);
    try {
      const res = await fetch("/app/export-rewards");
      if (!res.ok) throw new Error("failed");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `rewards-members-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setExportError("The download didn't work. Please try again.");
    } finally {
      setExporting(false);
    }
  }

  // Calculator: starts at the top tier's level so the owner sees the most important number first.
  const [calcSpend, setCalcSpend] = useState(() => program.tiers[program.tiers.length - 1]?.minSpend || 1000);
  const calc = spendCalculator(calcSpend, program);

  return (
    <s-page heading="Rewards (beta)">
      <s-banner tone="info" heading="Rewards is in beta">
        Rewards is new and still being finished. Try it out and tell us what you think; some details may change before it's final.
      </s-banner>
      {result?.message ? <s-banner tone="success">{result.message}</s-banner> : null}
      {result?.error || askError ? <s-banner tone="critical">{result?.error || askError}</s-banner> : null}

      <s-section heading={program.enabled ? "Rewards are ON" : "Rewards are off"}>
        {program.enabled ? (
          <div style={{ display: "grid", gap: 10 }}>
            <s-paragraph>
              {memberCount} customer{memberCount === 1 ? "" : "s"} earning points · {amount(redeemedDollars)} store credit cashed in so far.
            </s-paragraph>
            <Form method="post">
              <input type="hidden" name="intent" value="disable" />
              <s-button type="submit" disabled={busy}>Turn rewards off</s-button>
            </Form>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            <s-paragraph>
              Customers earn points on every paid order (shop items and auction wins), get bonuses for winning and for
              bidding every week, and turn points into real store credit. It takes on your theme's look automatically.
            </s-paragraph>
            {need.length ? (
              <s-paragraph>
                Turning it on asks you once for two extra permissions: to see paid orders (to give points) and to add
                store credit (when a customer cashes in). Rewards never touch prices, payments or addresses.
              </s-paragraph>
            ) : null}
            <div><s-button variant="primary" onClick={turnOn} disabled={busy || asking}>Turn on rewards</s-button></div>
          </div>
        )}
      </s-section>

      {buy ? <BuySection key={`${buy.days}|${buy.minSpend}|${buy.credit}`} buy={buy} shop={shop} busy={busy} rewardsOn={program.enabled} /> : null}

      {wheel ? <WheelSection wheel={wheel} shop={shop} busy={busy} rewardsOn={program.enabled} /> : null}

      <s-section heading="Earning rules">
        <Form method="post" style={{ display: "grid", gap: 14, maxWidth: 720 }}>
          <input type="hidden" name="intent" value="save" />
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
            <s-number-field label={`Points per ${words.one} spent`} name="pointsPerDollar" min="0" max="100" value={String(program.pointsPerDollar)} />
            <s-number-field label={`Points for ${words.one} of store credit`} name="pointsPerCredit" min="1" value={String(program.pointsPerCredit)} details={`100 means 100 points = ${words.one} (500 points = ${words.five})`} />
            <s-number-field label="Auction win bonus (paid when the win is paid for)" name="winBonus" min="0" value={String(program.winBonus)} />
            <s-number-field label="Weekly bid streak bonus" name="streakBonus" min="0" value={String(program.streakBonus)} />
            <s-number-field label="Weeks in a row for the streak" name="streakWeeks" min="2" max="52" value={String(program.streakWeeks)} />
            <s-number-field label="Points expire after (months without activity, 0 = never)" name="expiryMonths" min="0" max="120" value={String(program.expiryMonths)} />
            <s-number-field label="Welcome bonus (once per customer)" name="signupBonus" min="0" value={String(program.signupBonus)} />
            <s-number-field label="Birthday bonus (once a year)" name="birthdayBonus" min="0" value={String(program.birthdayBonus)} details="Customers save their birthday in the Rewards panel" />
            <s-number-field label="Referral: points for the member who shared" name="referralBonus" min="0" value={String(program.referralBonus)} details="Paid when the friend's first order is paid" />
            <s-number-field label="Referral: points for the friend" name="friendBonus" min="0" value={String(program.friendBonus)} details={`On their first order (${words.minReferral} or more)`} />
            <s-number-field label="Share on social media (once a day)" name="shareBonus" min="0" value={String(program.shareBonus)} details="Facebook, Instagram, TikTok, texts. 0 turns it off" />
            {clubShop ? (
              <s-select label="Hellfire Club orders earn" name="clubMultiplier" value={String(program.clubMultiplier || 2)} details="Points on Hellfire Club orders once you mark them paid (on top of tier boosts). The money counts toward tiers like a store order; the extra points don't.">
                <s-option value="1">Normal points (1x)</s-option>
                <s-option value="1.5">1.5x points</s-option>
                <s-option value="2">Double points (2x)</s-option>
                <s-option value="3">Triple points (3x)</s-option>
              </s-select>
            ) : null}
            {clubShop ? (
              <div style={box}>
                <s-text type="strong">Hellfire Club orders in Shopify</s-text>
                {clubCancel || cancelAsk === "granted" ? (
                  <s-paragraph>✅ On. When you cancel a Club order in the Club, its $0 Shopify order is cancelled too (no email to the buyer).</s-paragraph>
                ) : (
                  <>
                    <s-paragraph>Let a Club order you cancel in the Club also cancel its $0 Shopify order, so you don't have to cancel it here by hand. Shopify asks you once.</s-paragraph>
                    <s-button type="button" onClick={allowClubCancel} disabled={cancelAsk === "asking" || undefined}>Allow cancelling Club orders</s-button>
                    {cancelAsk && cancelAsk !== "asking" ? <s-paragraph>{cancelAsk}</s-paragraph> : null}
                  </>
                )}
              </div>
            ) : null}
          </div>

          <s-heading>Tiers</s-heading>
          <s-paragraph>
            Name them anything and use as many as you like (1 to {MAX_TIERS}). A tier is reached by money spent in your
            store over time (products only, after discounts; no tax, shipping or gift cards; refunds come back off),
            plus welcome, auction win, bid streak and birthday bonuses. Tier boosts, share and referral points,
            hand-given points and cashing in never change a tier. Customers see their progress in points. The first
            tier is where everyone starts.
          </s-paragraph>
          <input type="hidden" name="tierKeys" value={rows.map((r) => r.key).join(",")} />
          {rows.map((r, i) => (
            <div key={r.key} style={box}>
              <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
                <s-text-field label={`Tier ${i + 1} name`} name={`tier${r.key}Name`} value={r.name || ""} required />
                {i === 0 ? (
                  <>
                    <input type="hidden" name={`tier${r.key}Min`} value="0" />
                    <s-number-field label={`Starts at (${words.sign} spent)`} value="0" disabled details="Everyone starts here" />
                  </>
                ) : (
                  <s-number-field label={`Starts at (${words.sign} spent)`} name={`tier${r.key}Min`} min="1" prefix={words.sign} value={String(r.minSpend ?? "")} />
                )}
                <s-number-field label="Points multiplier" name={`tier${r.key}Mult`} min="0.1" max="5" step="0.05" value={String(r.multiplier ?? 1)} details="1.5 = 50% more points" />
              </div>
              <s-text-field label="Perk shown to customers" name={`tier${r.key}Perk`} value={r.perk || ""} />
              {rows.length > 1 ? (
                <div><s-button tone="critical" variant="tertiary" onClick={() => removeTier(r.key)}>Remove this tier</s-button></div>
              ) : null}
            </div>
          ))}
          {rows.length < MAX_TIERS ? (
            <div><s-button onClick={addTier}>+ Add a tier</s-button></div>
          ) : null}
          <div><s-button type="submit" variant="primary" disabled={busy}>Save</s-button></div>
        </Form>
      </s-section>

      <s-section heading="Double-points event">
        <s-paragraph>
          Pick a time window and every order placed in it earns extra points (on top of tier boosts). Customers see it
          in their Rewards panel and on product pages, starting a week before. Extra event points don't change tiers.
        </s-paragraph>
        <s-paragraph><strong>{evState}</strong></s-paragraph>
        <Form method="post" style={{ display: "grid", gap: 12, maxWidth: 720 }}>
          <input type="hidden" name="intent" value="event" />
          <input type="hidden" name="eventStart" value={asIso(evStart)} />
          <input type="hidden" name="eventEnd" value={asIso(evEnd)} />
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
            <s-text-field label="Event name" name="eventName" maxLength="40" value={program.event?.name || ""} placeholder="e.g. Black Friday" />
            <s-select label="Points" name="eventMultiplier" value={String(program.event?.multiplier || 2)}>
              <s-option value="1.5">1.5x points</s-option>
              <s-option value="2">2x points (double)</s-option>
              <s-option value="3">3x points (triple)</s-option>
            </s-select>
          </div>
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>Starts
              <input type="datetime-local" value={evStart} onChange={(e) => setEvStart(e.target.value)} required
                style={{ padding: "8px 10px", border: "1px solid #8a8a8a", borderRadius: 8, font: "inherit" }} />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>Ends
              <input type="datetime-local" value={evEnd} onChange={(e) => setEvEnd(e.target.value)} required
                style={{ padding: "8px 10px", border: "1px solid #8a8a8a", borderRadius: 8, font: "inherit" }} />
            </label>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <s-button type="submit" variant="primary" disabled={busy}>Save event</s-button>
          </div>
        </Form>
        {program.event ? (
          <Form method="post" style={{ marginTop: 8 }}>
            <input type="hidden" name="intent" value="event-clear" />
            <s-button type="submit" tone="critical" variant="tertiary" disabled={busy}>Remove event</s-button>
          </Form>
        ) : null}
      </s-section>

      <s-section heading="Add points by hand">
        <s-paragraph>
          For giveaways, fixes, or purchases made off the site (in person, at a show). The customer needs an account
          in your store. Use a minus number to take points away.
        </s-paragraph>
        <Form method="post" style={{ display: "grid", gap: 12, maxWidth: 720 }}>
          <input type="hidden" name="intent" value="adjust" />
          <s-email-field label="Customer's email" name="email" required />
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
            <s-number-field label="Points to add (or remove)" name="points" step="1" details="Giveaways and fixes. Doesn't change their tier" />
            <s-number-field label={`Off-site purchase (${words.sign})`} name="purchase" min="0" step="0.01" prefix={words.sign} details="Earns points at their tier's rate and counts toward their tier" />
          </div>
          <s-text-field label="Note the customer sees" name="note" maxLength="80" placeholder="e.g. Instagram giveaway winner" />
          <div><s-button type="submit" variant="primary" disabled={busy}>Save</s-button></div>
        </Form>
      </s-section>

      <s-section heading="Change a customer's birthday">
        <s-paragraph>
          Customers can save their birthday once and can't change it. If someone made a mistake, change it here.
          The birthday bonus still pays at most once a year, so a change can't pay twice.
        </s-paragraph>
        <Form method="post" style={{ display: "grid", gap: 12, maxWidth: 720 }}>
          <input type="hidden" name="intent" value="birthday" />
          <s-email-field label="Customer's email" name="email" required />
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
            <s-select label="Month" name="month">
              {["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
                .map((m, i) => <s-option key={m} value={String(i + 1)}>{m}</s-option>)}
            </s-select>
            <s-number-field label="Day" name="day" min="1" max="31" required />
          </div>
          <div><s-button type="submit" disabled={busy}>Save birthday</s-button></div>
        </Form>
      </s-section>

      <s-section heading="Calculator">
        <s-paragraph>
          What a customer earns from orders alone (bonuses not included), using your saved settings. Change a setting,
          save, and check again.
        </s-paragraph>
        <div style={{ display: "grid", gap: 12, maxWidth: 720 }}>
          <div style={{ maxWidth: 260 }}>
            <s-number-field label={`If a customer spends (${words.sign})`} min="0" prefix={words.sign} value={String(calcSpend)}
              onInput={(e) => setCalcSpend(e.target.value)} onChange={(e) => setCalcSpend(e.target.value)} />
          </div>
          <div style={box}>
            <s-paragraph>
              They reach <strong>{calc.tier.name}</strong>, earn <strong>{calc.points.toLocaleString()} points</strong>, worth{" "}
              <strong>{cash(calc.value)}</strong> in store credit ({calc.spend > 0 ? ((calc.value / calc.spend) * 100).toFixed(2) : "0.00"}% back).
            </s-paragraph>
          </div>
          <ol style={{ margin: 0, paddingLeft: 22, display: "grid", gap: 8, fontSize: 14 }}>
            {program.tiers.map((t, i) => {
              const at = spendCalculator(t.minSpend, program);
              const back = (p) => ((p.pointsPerDollar * t.multiplier * 100) / p.pointsPerCredit).toFixed(2).replace(/\.?0+$/, "");
              return (
                <li key={t.name}>
                  <strong>{t.name}</strong>: {i === 0 ? "where everyone starts" : `reached after ${amount(t.minSpend)} spent`}.
                  {" "}Earns {back(program)}% back.
                  {i > 0 ? ` By then a customer has collected about ${at.points.toLocaleString()} points (${cash(at.value)}) along the way. Points never pay for a tier.` : ""}
                </li>
              );
            })}
          </ol>
        </div>
      </s-section>

      <s-section heading="Download your members">
        <s-paragraph>
          Every rewards member as a spreadsheet (opens in Excel or Google Sheets): name, email, tier, points, what
          their points are worth, money spent, birthday and referral code. Your data, any time.
        </s-paragraph>
        <div><s-button onClick={downloadMembers} disabled={exporting}>{exporting ? "Preparing…" : "Download members (CSV)"}</s-button></div>
        {exportError ? <s-paragraph>{exportError}</s-paragraph> : null}
      </s-section>

      {members.length ? (
        <s-section heading="Top members">
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
              <thead><tr>{["Customer", "Tier", "Spent all time", "Points now", "Earned all time"].map((h) => (
                <th key={h} style={{ textAlign: "left", padding: "8px 6px", borderBottom: "1px solid #e3e3e3" }}>{h}</th>))}</tr></thead>
              <tbody>{members.map((m, i) => (
                <tr key={i}>
                  <td style={{ padding: "8px 6px" }}>{m.name || m.email || "Customer"}</td>
                  <td style={{ padding: "8px 6px" }}>{m.tier}</td>
                  <td style={{ padding: "8px 6px" }}>{amount(m.lifetimeSpend)}</td>
                  <td style={{ padding: "8px 6px" }}>{m.points.toLocaleString()}</td>
                  <td style={{ padding: "8px 6px" }}>{m.lifetimePoints.toLocaleString()}</td>
                </tr>))}</tbody>
            </table>
          </div>
        </s-section>
      ) : null}
    </s-page>
  );
}
