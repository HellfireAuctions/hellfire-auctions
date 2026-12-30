import { useEffect, useMemo, useRef, useState } from "react";
import { useActionData, useLoaderData, useNavigation, useSubmit } from "react-router";
import { authenticate } from "../shopify.server";
import { shopCurrency } from "../currency.server";
import { activeRewards } from "../rewards.server";
import { subscribeWheel, unsubscribeWheel } from "../rewards-shopify.server";
import { getStoreWheel, saveStoreWheel, storeSpins, storeWheelAllowed, storeWheelPaid } from "../store-wheel.server";
import { CODE_DAYS, MAX_PRIZES, PRIZE_TYPES, chances, isCode, prizeLabel, readPrizes, scopesFor, wheelSlices } from "../store-wheel-core";
import { drawPlayer } from "../draw-player";

const plain = (text, vars = {}) => Object.keys(vars).reduce((out, k) => out.split("{" + k + "}").join(vars[k]), text);

async function granted(admin) {
  const body = await (await admin.graphql(`#graphql
    query WheelScopes { currentAppInstallation { accessScopes { handle } } }`)).json();
  return (body?.data?.currentAppInstallation?.accessScopes || []).map((s) => s.handle);
}
const missing = (have, want) => want.filter((s) => !have.includes(s) && !(s.startsWith("read_") && have.includes("write_" + s.slice(5))));

export const loader = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  if (!storeWheelAllowed(shop)) throw new Response("Not found", { status: 404 });
  const [paid, wheel, spins, currency, have, rewards] = await Promise.all([storeWheelPaid(shop), getStoreWheel(shop), storeSpins(shop), shopCurrency(shop), granted(admin).catch(() => []), activeRewards(shop).then(Boolean).catch(() => false)]);
  return {
    paid, wheel, currency, have, rewards, shop, store: shop.replace(".myshopify.com", ""),
    spins: spins.map((s) => ({ id: s.id, order: s.orderName, orderId: s.orderId.split("/").pop(), name: s.name, info: s.prizeInfo, prize: s.prize, delivered: s.delivered })),
  };
};

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  if (!storeWheelAllowed(shop)) throw new Response("Not found", { status: 404 });
  const form = await request.formData(), intent = String(form.get("intent") || ""), now = await getStoreWheel(shop);
  if (intent === "off") { // always possible, whatever the plan
    await saveStoreWheel(shop, { ...now, enabled: false });
    await unsubscribeWheel(admin).catch((e) => console.error("[WHEEL] unsubscribe", e?.message || e));
    return { message: "The prize wheel is off. Spins already earned still work." };
  }
  if (!(await storeWheelPaid(shop))) return { error: "The prize wheel comes with the Inferno plan." };
  if (intent !== "save" && intent !== "on") return { error: "Unknown action." };
  let prizes;
  try { prizes = JSON.parse(String(form.get("prizes") || "[]")); } catch { prizes = []; }
  const checked = readPrizes(prizes);
  if (checked.error) return checked;
  const enabled = intent === "on" || now.enabled;
  if (enabled && missing(await granted(admin), scopesFor(checked.prizes)).length) return { error: "Shopify hasn't given the permissions these prizes need yet. Try again and approve them." };
  if (enabled) {
    const hooked = await subscribeWheel(admin);
    if (!hooked.ok) return { error: "Couldn't connect to your orders: " + hooked.errors.join("; ") };
  }
  const r = await saveStoreWheel(shop, { enabled, prizes: checked.prizes, minOrder: form.get("minOrder"), codeDays: form.get("codeDays") });
  if (r.error) return r;
  return { message: intent === "on" ? "The prize wheel is on. Every new customer's first paid order earns a spin from now on." : "Wheel saved." };
};

const input = { font: "inherit", fontSize: 16, color: "#1f2a33", padding: "10px 12px", border: "1px solid #b5bfc7", borderRadius: 6, background: "#fff", width: "100%", boxSizing: "border-box", minHeight: 46 };
const field = { display: "grid", gap: 5, fontSize: 14, color: "#4a5560" };

/** The wheel exactly as a shopper sees it, redrawn as the owner types. */
export function WheelPreview({ prizes, currency }) {
  const canvas = useRef(null), player = useRef(null);
  const feed = useMemo(() => {
    const slices = wheelSlices(prizes);
    return { game: "WHEEL", names: slices.map((s) => prizeLabel(prizes[s.prize], plain, "en-US", currency)), sizes: slices.map((s) => s.size), hues: slices.map((s) => s.prize), noCard: true, hint: "" };
  }, [prizes, currency]);
  const start = useRef(feed);
  useEffect(() => { player.current = drawPlayer(canvas.current, start.current); return () => player.current.destroy(); }, []);
  useEffect(() => { player.current?.update(feed); }, [feed]);
  return <div style={{ maxWidth: 420 }}><canvas ref={canvas} style={{ display: "block", width: "100%" }} role="img" aria-label="Your prize wheel" /></div>;
}

export default function PrizeWheel() {
  const { paid, wheel, currency, have, rewards, shop, store, spins } = useLoaderData();
  const result = useActionData(), submit = useSubmit(), busy = useNavigation().state !== "idle";
  const next = useRef(0);
  const [rows, setRows] = useState(() => wheel.prizes.map((p) => ({ ...p, value: p.value ?? "", key: next.current++ })));
  const [minOrder, setMin] = useState(String(wheel.minOrder)), [codeDays, setDays] = useState(String(wheel.codeDays)), [msg, setMsg] = useState(null);
  const checked = readPrizes(rows), [good, setGood] = useState(wheel.prizes);
  const text = JSON.stringify(checked.prizes || null);
  useEffect(() => { if (text !== "null") setGood(JSON.parse(text)); }, [text]);
  const share = chances(rows.map((r) => ({ odds: Number(r.odds) > 0 ? Number(r.odds) : 0 })));
  const set = (key, change) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const sign = new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(1).find((p) => p.type === "currency")?.value || "$";

  async function save(intent) {
    setMsg(null);
    if (checked.error) return setMsg(checked.error);
    const need = missing(have, scopesFor(checked.prizes));
    if (need.length && (intent === "on" || wheel.enabled)) {
      try {
        // eslint-disable-next-line no-undef
        const res = await shopify.scopes.request(need);
        if (res?.result !== "granted-all") return setMsg("The wheel needs those permissions to see first orders and hand out these prizes. Nothing was changed.");
      } catch (e) {
        return setMsg("Shopify couldn't show the permission request: " + (e?.message || e));
      }
    }
    submit({ intent, prizes: JSON.stringify(checked.prizes), minOrder, codeDays }, { method: "post" });
  }

  const latest = spins.length ? (
    <s-section heading="Latest spins">
      <div style={{ display: "grid", gap: 8 }}>
        {spins.map((s) => (
          <div key={s.id} style={{ fontSize: 15 }}>
            <a href={`https://admin.shopify.com/store/${store}/orders/${s.orderId}`} target="_blank" rel="noreferrer">{s.order || "Order"}</a>
            {" "}{s.name || "Customer"}: {s.prize ? (s.info ? prizeLabel(s.info, plain, "en-US", currency) : s.prize) : "hasn't spun yet"}{s.prize && !s.delivered ? ". Needs you: please add it by hand." : ""}
          </div>
        ))}
      </div>
    </s-section>
  ) : null;

  if (!paid) return (
    <s-page heading="Prize wheel (beta)">
      {result?.message ? <s-banner tone="success">{result.message}</s-banner> : null}
      <s-section heading="The prize wheel comes with the Inferno plan">
        <s-paragraph>Every new customer&rsquo;s first order earns a spin on your own prize wheel. You choose the prizes, and discount codes and store credit are handed out by themselves.</s-paragraph>
        <s-paragraph><s-link href="/app/plans">See plans</s-link></s-paragraph>
        {wheel.enabled ? <><s-paragraph>Your wheel is paused. No new spins are earned on this plan, and spins already earned still work.</s-paragraph><s-button disabled={busy || undefined} onClick={() => submit({ intent: "off" }, { method: "post" })}>Turn the wheel off</s-button></> : null}
      </s-section>
      {latest}
    </s-page>
  );
  return (
    <s-page heading="Prize wheel (beta)">
      {result?.message ? <s-banner tone="success">{result.message}</s-banner> : null}
      {result?.error || msg ? <s-banner tone="critical">{msg || result.error}</s-banner> : null}
      <s-section heading={wheel.enabled ? "Your prize wheel is on" : "Your prize wheel is off"}>
        <s-paragraph>A new customer&rsquo;s first paid order earns one free spin. They get the link by email, and every slice wins something.</s-paragraph>
        <WheelPreview prizes={good} currency={currency} />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          {wheel.enabled ? <s-button disabled={busy || undefined} onClick={() => submit({ intent: "off" }, { method: "post" })}>Turn the wheel off</s-button>
            : <s-button variant="primary" disabled={busy || undefined} onClick={() => save("on")}>Save and turn on the wheel</s-button>}
          <s-button href={`https://${shop}/apps/hellfire-auctions/spin?demo=1`} target="_blank">Try a practice spin</s-button>
        </div>
      </s-section>
      <s-section heading="Your prizes">
        <s-paragraph>A bigger &ldquo;how often&rdquo; number means a wider slice that wins more. The chance shown is the real one.</s-paragraph>
        <div style={{ display: "grid", gap: 14, marginTop: 12 }}>
          {rows.map((r, i) => {
            const kind = PRIZE_TYPES[r.type], chance = share[i] * 100;
            return (
              <div key={r.key} style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", alignItems: "end", borderTop: "1px solid #e3e3e3", paddingTop: 14 }}>
                <label style={field}>Prize {i + 1}
                  <select style={input} value={r.type} onChange={(e) => set(r.key, { type: e.target.value, value: "", text: "" })}>
                    {Object.entries(PRIZE_TYPES).filter(([k]) => k !== "points" || rewards || r.type === "points").map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
                  </select>
                </label>
                {kind.unit ? <label style={field}>{kind.unit === "%" ? "Percent" : kind.unit === "points" ? "Points" : `Amount (${sign})`}
                  <input style={input} type="number" inputMode="decimal" min={kind.min} max={kind.max} step={kind.whole ? 1 : "any"} value={r.value} onChange={(e) => set(r.key, { value: e.target.value })} />
                </label> : null}
                {kind.text ? <label style={field}>What is it?<input style={input} maxLength={40} value={r.text} placeholder="Mystery gift" onChange={(e) => set(r.key, { text: e.target.value })} /></label> : null}
                <label style={field}>How often
                  <input style={input} type="number" inputMode="decimal" min="0.1" max="1000" step="any" value={r.odds} onChange={(e) => set(r.key, { odds: e.target.value })} />
                </label>
                <div style={{ fontSize: 14, minHeight: 46, display: "flex", alignItems: "center", gap: 10, justifyContent: "space-between" }}>
                  <span>{chance.toFixed(1).replace(/\.0$/, "")} in 100 spins</span>
                  <s-button variant="tertiary" accessibilityLabel={`Remove prize ${i + 1}`} disabled={rows.length <= 2 || undefined} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>Remove</s-button>
                </div>
              </div>
            );
          })}
        </div>
        {rows.length < MAX_PRIZES ? <div style={{ marginTop: 14 }}><s-button onClick={() => setRows([...rows, { type: "percent", value: "", text: "", odds: 10, key: next.current++ }])}>Add a prize</s-button></div> : null}
        <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", marginTop: 20 }}>
          <label style={field}>Smallest order that earns a spin ({sign})<input style={input} type="number" inputMode="decimal" min="0" step="any" value={minOrder} onChange={(e) => setMin(e.target.value)} /></label>
          {rows.some((r) => isCode(r.type)) ? <label style={field}>Discount codes are good for
            <select style={input} value={codeDays} onChange={(e) => setDays(e.target.value)}>{CODE_DAYS.map((d) => <option key={d} value={d}>{d === 0 ? "As long as you like" : d === 365 ? "1 year" : `${d} days`}</option>)}</select>
          </label> : null}
        </div>
        {checked.error ? <s-paragraph>{checked.error}</s-paragraph> : null}
        <div style={{ marginTop: 14 }}><s-button variant={wheel.enabled ? "primary" : undefined} disabled={busy || Boolean(checked.error) || undefined} onClick={() => save("save")}>Save the wheel</s-button></div>
        <div style={{ marginTop: 16 }}><s-paragraph>Discount codes, store credit and points are handed out by themselves. For a free gift, the order gets a note and a PRIZE WHEEL tag, and you get an email. Rules about prizes that come with a purchase differ from place to place, so check the ones where you and your customers live.</s-paragraph></div>
      </s-section>
      {latest}
    </s-page>
  );
}
