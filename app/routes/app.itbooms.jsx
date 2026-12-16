import { useState } from "react";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { authenticate } from "../shopify.server";

// It Booms (private beta): the brain's suggestions for this store, to approve, change or skip.
// Shown only for stores in ITBOOMS_SHOPS. The brain runs on its own server (ITBOOMS_URL); this page only talks to it.

const BRAIN = () => String(process.env.ITBOOMS_URL || "").replace(/\/$/, "");
const allowed = (shop) => String(process.env.ITBOOMS_SHOPS || "").toLowerCase().split(",").map((s) => s.trim()).includes(shop.toLowerCase());
const businessFor = () => process.env.ITBOOMS_BUSINESS || "hellfire-frags";

async function brain(path, init = {}) {
  const res = await fetch(BRAIN() + path, {
    ...init,
    headers: { "Content-Type": "application/json", "x-api-key": process.env.ITBOOMS_ADMIN_KEY || "", ...(init.headers || {}) },
    signal: AbortSignal.timeout(60_000), // the brain may be waking up (free server)
  });
  if (!res.ok) throw new Error(`It Booms said ${res.status}`);
  return res.json();
}

export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  if (!allowed(session.shop)) throw new Response("Not found", { status: 404 });
  const b = businessFor();
  try {
    const [overview, approvals] = await Promise.all([brain(`/api/b/${b}/overview`), brain(`/api/b/${b}/approvals`)]);
    return { ok: true, running: Boolean(overview.running), approvals };
  } catch (e) {
    return { ok: false, error: String(e.message || e), approvals: [] };
  }
};

export const action = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  if (!allowed(session.shop)) throw new Response("Not found", { status: 404 });
  const form = await request.formData();
  const intent = String(form.get("intent") || "");
  const id = encodeURIComponent(String(form.get("id") || ""));
  try {
    if (intent === "run") {
      await brain(`/api/b/${businessFor()}/cycle`, { method: "POST" });
      return { message: "It Booms is working. New suggestions show up here in a few minutes." };
    }
    if (intent === "approve") { await brain(`/api/actions/${id}/approve`, { method: "POST" }); return { message: "Approved. It goes live on your store now." }; }
    if (intent === "skip") { await brain(`/api/actions/${id}/reject`, { method: "POST" }); return { message: "Skipped." }; }
    if (intent === "edit") {
      const payload = JSON.parse(String(form.get("payload") || "{}"));
      await brain(`/api/actions/${id}/edit-approve`, { method: "POST", body: JSON.stringify(payload) });
      return { message: "Your version is approved and going live." };
    }
  } catch (e) {
    return { error: "It Booms couldn't do that right now: " + (e.message || e) };
  }
  return { error: "Unknown action." };
};

const TYPE_LABEL = {
  "product.seo.update": "Google listing",
  "product.description.update": "Product description",
  "blog.publish": "Blog post",
  "social.publish": "Social post",
};
const FIELD_LABEL = { seo_title: "Google title", seo_description: "Google snippet", description_html: "Description" };
const plain = (v) => String(v ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

function Suggestion({ a, busy }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => ({ ...a.after }));
  const box = { border: "1px solid #e3e3e3", borderRadius: 12, padding: 16, background: "#fff", display: "grid", gap: 10 };
  return (
    <div style={box}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <strong>{a.title}</strong>
        <span style={{ fontSize: 12, background: "#f1f1f1", borderRadius: 999, padding: "2px 10px" }}>{TYPE_LABEL[a.type] || a.type}</span>
      </div>
      {a.reason ? <div style={{ color: "#616161", fontSize: 14 }}>{a.reason}</div> : null}
      {Object.keys(a.after || {}).map((k) => (
        <div key={k} style={{ display: "grid", gap: 4 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>{FIELD_LABEL[k] || k}</div>
          {a.before && a.before[k] != null ? (
            <div style={{ fontSize: 13, color: "#8a8a8a" }}>Now: {plain(a.before[k]) || "(empty)"}</div>
          ) : null}
          {editing ? (
            <textarea value={draft[k] ?? ""} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} rows={k === "description_html" ? 6 : 2}
              style={{ width: "100%", padding: 8, border: "1px solid #8a8a8a", borderRadius: 8, font: "inherit" }} />
          ) : (
            <div style={{ fontSize: 14 }}>New: {plain(a.after[k])}</div>
          )}
        </div>
      ))}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {editing ? (
          <Form method="post">
            <input type="hidden" name="intent" value="edit" />
            <input type="hidden" name="id" value={a.id} />
            <input type="hidden" name="payload" value={JSON.stringify(draft)} />
            <s-button type="submit" variant="primary" disabled={busy}>Approve my version</s-button>
          </Form>
        ) : (
          <Form method="post">
            <input type="hidden" name="intent" value="approve" />
            <input type="hidden" name="id" value={a.id} />
            <s-button type="submit" variant="primary" disabled={busy}>Approve</s-button>
          </Form>
        )}
        <s-button onClick={() => setEditing(!editing)}>{editing ? "Cancel change" : "Change it"}</s-button>
        <Form method="post">
          <input type="hidden" name="intent" value="skip" />
          <input type="hidden" name="id" value={a.id} />
          <s-button type="submit" variant="tertiary" disabled={busy}>Skip</s-button>
        </Form>
      </div>
    </div>
  );
}

export default function ItBooms() {
  const data = useLoaderData();
  const result = useActionData();
  const busy = useNavigation().state !== "idle";
  return (
    <s-page heading="It Booms (beta)">
      {result?.message ? <s-banner tone="success">{result.message}</s-banner> : null}
      {result?.error ? <s-banner tone="critical">{result.error}</s-banner> : null}
      <s-section heading="Your growth engine">
        <s-paragraph>
          It Booms studies your store and suggests improvements. Nothing goes live until you approve it here.
          It can never touch prices, discounts, stock, orders or customers.
        </s-paragraph>
        {!data.ok ? <s-banner tone="warning">It Booms isn't reachable right now ({data.error}). It may be waking up: refresh in a minute.</s-banner> : null}
        <Form method="post">
          <input type="hidden" name="intent" value="run" />
          <s-button type="submit" disabled={busy || data.running}>{data.running ? "It Booms is working…" : "Run It Booms now"}</s-button>
        </Form>
      </s-section>
      <s-section heading={`Waiting for your OK (${data.approvals.length})`}>
        {data.approvals.length ? (
          <div style={{ display: "grid", gap: 12 }}>
            {data.approvals.slice(0, 30).map((a) => <Suggestion key={a.id} a={a} busy={busy} />)}
          </div>
        ) : (
          <s-paragraph>Nothing waiting. Press "Run It Booms now" and suggestions will show up here.</s-paragraph>
        )}
      </s-section>
    </s-page>
  );
}
