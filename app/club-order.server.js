// Hellfire Club -> Shopify order (for labels and Shopify's shipping email).
// When the Club marks an order paid, it sends the buyer, address and item names here. This makes a Shopify order where
// EVERY price is $0, so Shopify keeps no record of what it sold for: the money side stays in the Club and Cash App.
// Custom line items (not store products), so store inventory never changes. Safe to send twice: an order is made once
// per Club order code (found again by its tag).

const ORDER_OF = `#graphql
  query ClubOrderFind($q: String!) { draftOrders(first: 5, query: $q) { nodes { id status tags order { id name } } } shop { currencyCode } }`;
const CREATE = `#graphql
  mutation ClubOrderCreate($input: DraftOrderInput!) { draftOrderCreate(input: $input) { draftOrder { id } userErrors { field message } } }`;
const COMPLETE = `#graphql
  mutation ClubOrderComplete($id: ID!) { draftOrderComplete(id: $id) { draftOrder { id status order { id name } } userErrors { field message } } }`;

const clip = (s, n) => String(s == null ? "" : s).trim().slice(0, n);
const errorsOf = (r, key) => (r?.errors || []).map((e) => e.message).concat((r?.data?.[key]?.userErrors || []).map((e) => e.message));

function addressInput(a, fallbackName) {
  if (!a) return null;
  const full = clip(a.name || fallbackName, 80).split(/\s+/);
  const out = {
    firstName: full[0] || "",
    lastName: full.slice(1).join(" ") || "",
    address1: clip(a.address1, 120),
    address2: clip(a.address2, 120) || undefined,
    city: clip(a.city, 80),
    provinceCode: clip(a.provinceCode, 3).toUpperCase(),
    zip: clip(a.zip, 12),
    countryCode: "US",
  };
  return out.address1 ? out : null;
}

// A Club order cancelled in the Club: cancel its $0 Shopify order too. Needs the optional write_orders permission
// (the owner allows it once on the Rewards page). No email to the buyer, nothing restocked (Club items aren't store stock).
const CANCEL = `#graphql
  mutation ClubOrderCancel($id: ID!, $note: String) {
    orderCancel(orderId: $id, reason: OTHER, restock: false, notifyCustomer: false, staffNote: $note) {
      job { id } orderCancelUserErrors { field message code }
    }
  }`;
export async function cancelClubOrder(shop, body) {
  const code = clip(body.code, 20);
  const id = clip(body.orderId, 80);
  if (!/^gid:\/\/shopify\/Order\/\d+$/.test(id)) return { ok: false, error: "bad order" };
  const { unauthenticated } = await import("./shopify.server.js");
  const { admin } = await unauthenticated.admin(shop);
  let r;
  try {
    r = await (await admin.graphql(CANCEL, { variables: { id, note: `Cancelled in the Hellfire Club (${code})` } })).json();
  } catch (e) {
    const msg = String(e?.message || e);
    if (/access|scope|permission|denied/i.test(msg)) return { ok: false, error: "needs permission" };
    throw e;
  }
  const errs = (r?.errors || []).map((e) => e.message).concat((r?.data?.orderCancel?.orderCancelUserErrors || []).map((e) => e.message));
  if (errs.some((m) => /access|scope|permission|denied/i.test(m))) return { ok: false, error: "needs permission" };
  if (errs.some((m) => /already.*cancel/i.test(m))) return { ok: true, already: true };
  if (errs.length) return { ok: false, error: errs.join(", ").slice(0, 200) };
  return { ok: true };
}

// A Club order fulfilled in Shopify: tell the Club (signed with CLUB_SECRET) so it marks the order shipped and gives the
// points. Shopify sends the buyer its own shipping email, so the Club doesn't send another.
export async function clubOrderShipped(order) {
  const tags = String(order?.tags || "").split(",").map((t) => t.trim());
  if (!tags.includes("Hellfire Club")) return null;
  const code = tags.find((t) => /^HF-[A-Z0-9]{4}$/.test(t));
  if (!code) return null;
  const secret = process.env.CLUB_SECRET || "";
  if (secret.length < 32) return { code, ok: false, error: "not set up" };
  const f = (order.fulfillments || []).find((x) => x.tracking_number) || (order.fulfillments || [])[0] || {};
  const raw = JSON.stringify({
    code,
    tracking: clip(f.tracking_number || (f.tracking_numbers || [])[0], 60),
    carrier: clip(f.tracking_company, 40),
    sentAt: Date.now(),
  });
  const sig = (await import("node:crypto")).createHmac("sha256", secret).update(raw).digest("hex");
  const url = (process.env.CLUB_URL || "https://live.hellfirefrags.com").replace(/\/+$/, "") + "/api/club/shipped";
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-hf-signature": sig }, body: raw });
  if (res.status >= 500) throw new Error("club " + res.status); // Shopify retries the webhook
  return { code, ...(await res.json().catch(() => ({}))) };
}

// The order-fulfilled notice is part of the rewards subscriptions; make sure this store has it (once per app start).
let hooksChecked = false;
async function ensureShippedHook(admin) {
  if (hooksChecked) return;
  hooksChecked = true;
  try {
    const { subscribeRewards } = await import("./rewards-shopify.server.js");
    const r = await subscribeRewards(admin);
    if (!r.ok) console.error("[CLUB ORDER] shipped notice:", r.errors.join("; "));
  } catch (e) {
    hooksChecked = false;
    console.error("[CLUB ORDER] shipped notice failed", e?.message || e);
  }
}

export async function makeClubOrder(shop, body) {
  const code = clip(body.code, 20);
  if (!/^HF-[A-Z0-9]{4}$/.test(code)) return { ok: false, error: "bad code" };
  const email = clip(body.email, 200).toLowerCase();
  const items = (Array.isArray(body.items) ? body.items : []).slice(0, 100)
    .map((i) => ({ title: clip(i.title, 250) || "Coral", quantity: Math.max(1, Math.min(99, Number(i.quantity) || 1)) }));
  if (!items.length) return { ok: false, error: "no items" };

  const { unauthenticated } = await import("./shopify.server.js");
  const { admin } = await unauthenticated.admin(shop);
  const gql = async (query, variables) => (await admin.graphql(query, { variables })).json();
  await ensureShippedHook(admin);

  // made before? (same Club order sent twice)
  const found = await gql(ORDER_OF, { q: `tag:'${code}'` });
  const currencyCode = found?.data?.shop?.currencyCode || "USD";
  const zero = { amount: "0.00", currencyCode };
  const prior = (found?.data?.draftOrders?.nodes || []).find((d) => (d.tags || []).includes(code));
  if (prior?.order) return { ok: true, already: true, orderId: prior.order.id, name: prior.order.name };

  let draftId = prior?.id || null;
  if (!draftId) {
    const ship = body.fulfil !== "pickup";
    const address = ship ? addressInput(body.address, body.name) : null;
    const how = body.fulfil === "pickup" ? "Local pickup" : body.fulfil === "prepaid" ? "Add to their earlier box (shipping already paid)" : "Ship";
    const note = [
      `Hellfire Club order ${code}. Paid outside Shopify.`,
      `Delivery: ${how}.`,
      body.cashtag ? `Cash App: ${clip(body.cashtag, 30)}` : "",
      ship && body.rawAddress ? `Address as the buyer typed it:\n${clip(body.rawAddress, 400)}` : "",
      ship && body.address && !body.address.ok ? "⚠️ Please check the address before buying the label." : "",
    ].filter(Boolean).join("\n");
    const input = {
      note,
      tags: ["Hellfire Club", code],
      taxExempt: true,
      lineItems: items.map((i) => ({ title: i.title, quantity: i.quantity, originalUnitPriceWithCurrency: zero, requiresShipping: ship, taxable: false })),
      customAttributes: [{ key: "Hellfire Club order", value: code }],
    };
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) input.email = email;
    if (address) input.shippingAddress = address;
    if (ship) input.shippingLine = { title: "Hellfire Club shipping", priceWithCurrency: zero };
    let made = await gql(CREATE, { input });
    let errs = errorsOf(made, "draftOrderCreate");
    if (errs.length && input.shippingAddress) {
      // an address Shopify won't take: make the order anyway with the address in the note, the owner fixes it in Shopify
      delete input.shippingAddress;
      input.note += "\n⚠️ Shopify didn't accept this address. Please add it before buying the label.";
      made = await gql(CREATE, { input });
      errs = errorsOf(made, "draftOrderCreate");
    }
    if (errs.length) return { ok: false, error: errs.join(", ").slice(0, 200) };
    draftId = made?.data?.draftOrderCreate?.draftOrder?.id;
    if (!draftId) return { ok: false, error: "Shopify did not make the order" };
  }

  const done = await gql(COMPLETE, { id: draftId });
  const cerrs = errorsOf(done, "draftOrderComplete");
  const order = done?.data?.draftOrderComplete?.draftOrder?.order;
  if (!order) return { ok: false, error: (cerrs.join(", ") || "Shopify did not finish the order").slice(0, 200) };
  return { ok: true, orderId: order.id, name: order.name };
}
