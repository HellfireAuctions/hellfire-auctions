import { useEffect, useState } from "react";
import { useActionData, useLoaderData, useNavigation, useRevalidator, useSubmit } from "react-router";
import { authenticate } from "../shopify.server";
import { shopCurrency } from "../currency.server";
import { CART_SCOPES, cartsAllowed, lookUp, setCartsEnabled, shopBook, subscribeCarts, unsubscribeCarts } from "../live-carts.server";
import { cartsView } from "../live-carts-core";
import { dayIn, localToUtc, validZone } from "../calendar-core";
import AnalyticsTabs from "../analytics-tabs";

async function granted(admin) {
  const res = await admin.graphql(`#graphql
    query CartScopes { currentAppInstallation { accessScopes { handle } } }`);
  const have = ((await res.json())?.data?.currentAppInstallation?.accessScopes || []).map((s) => s.handle);
  return CART_SCOPES.every((s) => have.includes(s) || have.includes(s.replace("read_", "write_")));
}

const zones = new Map(); // shop -> { zone, at }: "today" starts at midnight in the store's own time zone
async function storeZone(admin, shop) {
  const hit = zones.get(shop);
  if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.zone;
  try {
    const res = await admin.graphql(`#graphql
      query CartsZone { shop { ianaTimezone } }`);
    const zone = validZone((await res.json())?.data?.shop?.ianaTimezone);
    zones.set(shop, { zone, at: Date.now() });
    return zone;
  } catch {
    return hit?.zone || validZone();
  }
}

export const loader = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  if (!cartsAllowed(shop)) throw new Response("Not found", { status: 404 });
  const s = await shopBook(shop);
  if (!s.paid) return { locked: true, enabled: false, wasOn: s.enabled };
  if (!s.enabled) return { enabled: false, allowed: await granted(admin).catch(() => false), scopes: CART_SCOPES };
  const photos = await lookUp(admin, shop);
  const zone = await storeZone(admin, shop);
  const now = Date.now();
  return { enabled: true, now, currency: await shopCurrency(shop), store: shop.replace(".myshopify.com", ""), ...cartsView(s.book, { now, photos, dayStart: localToUtc(dayIn(now, zone), "00:00", zone).getTime() }) };
};

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  if (!cartsAllowed(shop)) throw new Response("Not found", { status: 404 });
  const form = await request.formData();
  try {
    if (form.get("intent") === "on") {
      if (!(await shopBook(shop)).paid) return { error: "Live Carts comes with the Inferno plan." };
      if (!(await granted(admin))) return { error: "Shopify hasn't given the permission yet. Press Turn on and approve it." };
      const errors = await subscribeCarts(admin);
      if (errors.length) return { error: "Shopify wouldn't connect the carts: " + errors.join("; ") };
      await setCartsEnabled(shop, true);
      return { message: "Live Carts is on. Carts show up here from now on, as shoppers add things." };
    }
    if (form.get("intent") === "off") {
      await setCartsEnabled(shop, false);
      await unsubscribeCarts(admin);
      return { message: "Live Carts is off." };
    }
  } catch (error) {
    console.error("[carts] switch failed:", error?.message || error);
    return { error: "That didn't work. Please try again in a minute." };
  }
  return { error: "Unknown action." };
};

const LABELS = { NOW: ["Shopping now", "#15803d"], CHECKOUT: ["Checking out", "#b45309"], BOUGHT: ["Bought", "#1d4ed8"], WAITING: ["In their cart", "#4b5563"] };
const FILTERS = [["ALL", "All"], ["NOW", "Shopping now"], ["CHECKOUT", "Checking out"], ["WAITING", "In their cart"], ["BOUGHT", "Bought"]];
const ago = (ms) => {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
};

function CartRow({ r, now, money, store }) {
  const [open, setOpen] = useState(false);
  const [label, color] = LABELS[r.status];
  const shown = open ? r.items : r.items.slice(0, 3);
  const count = r.items.reduce((s, i) => s + i.quantity, 0);
  const admin = `https://admin.shopify.com/store/${store}`;
  return (
    <div style={{ padding: "16px 0", borderTop: "1px solid #e3e3e3", display: "grid", gap: 10 }}>
      <div style={{ display: "flex", gap: 12, justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 16, overflowWrap: "anywhere" }}>
            {r.customer ? <a href={`${admin}/customers/${r.customer}`} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>{r.name || r.email || "Customer"}</a> : r.name || r.email || "Guest"}
          </div>
          <div style={{ fontSize: 14, color: "#4a5560" }}>{count} item{count === 1 ? "" : "s"}, {ago(now - r.at)}{r.order ? <>, order <a href={`${admin}/orders/${r.orderId}`} target="_blank" rel="noreferrer">{r.order}</a></> : null}</div>
        </div>
        <div style={{ textAlign: "right", flex: "none" }}>
          <div style={{ fontWeight: 700, fontSize: 16 }}>{money(r.total)}</div>
          <span style={{ display: "inline-block", marginTop: 4, background: color, color: "#fff", borderRadius: 6, padding: "3px 8px", fontSize: 12, fontWeight: 600 }}>{label}</span>
        </div>
      </div>
      {shown.map((i, k) => (
        <div key={k} style={{ display: "flex", gap: 12, alignItems: "center" }}>
          {i.photo ? <img src={i.photo} alt="" width="56" height="56" loading="lazy" style={{ objectFit: "cover", borderRadius: 8, flex: "none" }} /> : <span style={{ width: 56, height: 56, borderRadius: 8, background: "#e8eaed", flex: "none" }} />}
          <span style={{ flex: 1, minWidth: 0, fontSize: 14, overflowWrap: "anywhere" }}>
            {i.product ? <a href={`${admin}/products/${i.product}`} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>{i.name}</a> : i.name}{i.variant ? `, ${i.variant}` : ""}{i.quantity > 1 ? ` × ${i.quantity}` : ""}
          </span>
          <span style={{ fontSize: 14, flex: "none" }}>{money(i.total)}</span>
        </div>
      ))}
      {r.items.length > 3 ? <div><s-button onClick={() => setOpen(!open)}>{open ? "Show less" : `Show all ${r.items.length}`}</s-button></div> : null}
    </div>
  );
}

export default function Carts() {
  const data = useLoaderData();
  const result = useActionData();
  const submit = useSubmit();
  const busy = useNavigation().state !== "idle";
  const { revalidate, state } = useRevalidator();
  const [filter, setFilter] = useState("ALL");
  const [find, setFind] = useState("");
  const [error, setError] = useState("");
  const on = data.enabled;
  useEffect(() => {
    if (!on) return undefined;
    const look = () => { if (document.visibilityState === "visible" && navigator.onLine !== false) revalidate(); };
    const t = setInterval(look, 15_000);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", look); };
  }, [on, revalidate]);

  async function turnOn() {
    setError("");
    if (!data.allowed) {
      try {
        // eslint-disable-next-line no-undef
        const r = await shopify.scopes.request(data.scopes);
        if (r?.result !== "granted-all") return setError("Live Carts needs that permission to see carts. Nothing was changed.");
      } catch (e) {
        return setError("Shopify couldn't show the permission request: " + (e?.message || e));
      }
    }
    submit({ intent: "on" }, { method: "post" });
  }
  const banners = (
    <>
      {result?.message ? <s-banner tone="success">{result.message}</s-banner> : null}
      {error || result?.error ? <s-banner tone="critical">{error || result.error}</s-banner> : null}
    </>
  );
  if (data.locked) {
    return (
      <s-page heading="Analytics">
        <AnalyticsTabs current="carts" />
        {banners}
        <s-section heading="Live Carts comes with the Inferno plan">
          <s-paragraph>Watch carts fill up as it happens: the photos, the total, and who it is when they&rsquo;re signed in or have started checking out.</s-paragraph>
          {data.wasOn ? <s-paragraph>Yours is paused, and it starts again by itself if you move back to Inferno.</s-paragraph> : null}
          <div style={{ marginTop: 12, display: "flex", gap: 10, flexWrap: "wrap" }}><s-button variant="primary" href="/app/plans">See plans</s-button>{data.wasOn ? <s-button disabled={busy || undefined} onClick={() => submit({ intent: "off" }, { method: "post" })}>Turn off</s-button> : null}</div>
        </s-section>
      </s-page>
    );
  }
  if (!on) {
    return (
      <s-page heading="Analytics">
      <AnalyticsTabs current="carts" />
        {banners}
        <s-section heading="See what shoppers are putting in their carts">
          <s-paragraph>Watch carts fill up as it happens: the photos, the total, and who it is when they&rsquo;re signed in or have started checking out. Everyone else shows as Guest.</s-paragraph>
          <div style={{ marginTop: 12 }}><s-button variant="primary" disabled={busy || undefined} onClick={turnOn}>Turn on Live Carts</s-button></div>
        </s-section>
      </s-page>
    );
  }
  const money = (c) => new Intl.NumberFormat("en-US", { style: "currency", currency: data.currency || "USD" }).format(c / 100);
  const words = find.trim().toLowerCase();
  const rows = data.rows.filter((r) => (filter === "ALL" || r.status === filter) && (!words || [r.name || "guest", r.email, r.order, ...r.items.map((i) => i.name)].join(" ").toLowerCase().includes(words)));
  const stat = (n, label, color) => (
    <div style={{ flex: "1 1 90px", background: "#fff", border: "1px solid #e3e3e3", borderRadius: 12, padding: "12px 14px" }}>
      <div style={{ fontSize: 28, fontWeight: 700, color }}>{n}</div><div style={{ fontSize: 14 }}>{label}</div>
    </div>
  );
  return (
    <s-page heading="Analytics">
      <AnalyticsTabs current="carts" />
      {banners}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "0 0 16px" }}>
        {stat(data.counts.now, "Shopping now", LABELS.NOW[1])}{stat(data.counts.checkout, "Checking out", LABELS.CHECKOUT[1])}{stat(data.counts.bought, "Bought today", LABELS.BOUGHT[1])}
      </div>
      <s-section>
        <input value={find} onChange={(e) => setFind(e.target.value)} aria-label="Search carts" placeholder="Search a name, email or product" style={{ font: "inherit", fontSize: 16, padding: "11px 12px", border: "1px solid #8a8a8a", borderRadius: 8, width: "100%", boxSizing: "border-box" }} />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
          {FILTERS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} style={{ font: "inherit", fontSize: 14, minHeight: 40, padding: "0 14px", borderRadius: 20, border: "1px solid #8a8a8a", cursor: "pointer", background: filter === key ? "#1f2a33" : "#fff", color: filter === key ? "#fff" : "#1f2a33" }}>{label}</button>
          ))}
        </div>
        {rows.length ? rows.map((r) => <CartRow key={r.key} r={r} now={data.now} money={money} store={data.store} />) : <s-paragraph>{data.rows.length ? "No carts match that." : "No carts yet. They show up here as soon as a shopper adds something."}</s-paragraph>}
      </s-section>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", margin: "12px 0" }}>
        <s-button onClick={() => revalidate()} disabled={state !== "idle" || undefined}>Refresh</s-button>
        <span style={{ fontSize: 14, flex: 1 }}>Updates by itself every 15 seconds. Carts are kept for 2 weeks.</span>
        <s-button disabled={busy || undefined} onClick={() => submit({ intent: "off" }, { method: "post" })}>Turn off</s-button>
      </div>
    </s-page>
  );
}
