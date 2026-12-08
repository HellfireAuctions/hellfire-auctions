import { useState } from "react";
import { Form, useActionData, useLoaderData, useNavigation, useSubmit } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { getProgram, saveProgram } from "../rewards.server";
import { normalizeTiers } from "../rewards-core";
import { REWARDS_SCOPES, rewardsAllowed, subscribeRewards, unsubscribeRewards } from "../rewards-shopify.server";

// Rewards settings. Off until the owner turns it on. Turning it on asks Shopify (once) for the two extra permissions
// rewards needs; nothing is asked of stores that never use rewards.

async function grantedScopes(admin) {
  const res = await admin.graphql(`#graphql
    query { currentAppInstallation { accessScopes { handle } } }`);
  const body = await res.json();
  return (body?.data?.currentAppInstallation?.accessScopes || []).map((s) => s.handle);
}

function missing(granted) {
  const have = new Set(granted);
  return REWARDS_SCOPES.filter((s) => !have.has(s) && !(s.startsWith("read_") && have.has("write_" + s.slice(5))));
}

export const loader = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  if (!rewardsAllowed(shop)) throw new Response("Not found", { status: 404 });
  const [program, granted, members, stats] = await Promise.all([
    getProgram(shop),
    grantedScopes(admin).catch(() => []),
    prisma.rewardsMember.findMany({ where: { shop }, orderBy: { lifetimePoints: "desc" }, take: 10,
      select: { name: true, email: true, points: true, lifetimePoints: true, tier: true } }),
    prisma.rewardsLedger.groupBy({ by: ["kind"], where: { shop }, _sum: { delta: true } }).catch(() => []),
  ]);
  const memberCount = await prisma.rewardsMember.count({ where: { shop } });
  const sum = (k) => Math.abs(stats.find((s) => s.kind === k)?._sum?.delta || 0);
  return {
    program, missing: missing(granted), members, memberCount, scopes: REWARDS_SCOPES,
    redeemedDollars: Math.floor(sum("redeem") / program.pointsPerCredit),
  };
};

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  if (!rewardsAllowed(shop)) throw new Response("Not found", { status: 404 });
  const form = await request.formData();
  const intent = String(form.get("intent") || "");
  const program = await getProgram(shop);

  if (intent === "enable") {
    const need = missing(await grantedScopes(admin));
    if (need.length) return { error: "Shopify hasn't given the permissions yet. Press Turn on and approve them." };
    const hooked = await subscribeRewards(admin);
    if (!hooked.ok) return { error: "Couldn't connect to your orders: " + hooked.errors.join("; ") };
    await saveProgram(shop, { ...program, enabled: true });
    return { message: "Rewards are on. Customers earn points on every paid order from now on." };
  }

  if (intent === "disable") {
    await unsubscribeRewards(admin).catch(() => {});
    await saveProgram(shop, { ...program, enabled: false });
    return { message: "Rewards are off. Customers keep the points they have; nothing new is earned until you turn it back on." };
  }

  if (intent === "save") {
    const num = (k) => form.get(k);
    const tiers = [0, 1, 2].map((i) => ({
      name: form.get(`tier${i}Name`), minPoints: form.get(`tier${i}Min`),
      multiplier: form.get(`tier${i}Mult`), perk: form.get(`tier${i}Perk`),
    })).filter((t) => String(t.name || "").trim());
    await saveProgram(shop, {
      ...program,
      pointsPerDollar: num("pointsPerDollar"), pointsPerCredit: num("pointsPerCredit"),
      winBonus: num("winBonus"), streakBonus: num("streakBonus"), streakWeeks: num("streakWeeks"),
      expiryMonths: num("expiryMonths"), tiers: normalizeTiers(tiers),
    });
    return { message: "Saved." };
  }
  return { error: "Unknown action." };
};

const box = { border: "1px solid #e3e3e3", borderRadius: 12, padding: 16, background: "#fff", display: "grid", gap: 12 };

export default function Rewards() {
  const { program, missing: need, members, memberCount, redeemedDollars, scopes } = useLoaderData();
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

  const t = program.tiers;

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
              {memberCount} customer{memberCount === 1 ? "" : "s"} earning points · ${redeemedDollars} store credit cashed in so far.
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

      <s-section heading="Earning rules">
        <Form method="post" style={{ display: "grid", gap: 14, maxWidth: 720 }}>
          <input type="hidden" name="intent" value="save" />
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
            <s-number-field label="Points per $1 spent" name="pointsPerDollar" min="0" max="100" value={String(program.pointsPerDollar)} />
            <s-number-field label="Points for $1 of store credit" name="pointsPerCredit" min="1" value={String(program.pointsPerCredit)} details="500 means 500 points = $1" />
            <s-number-field label="Auction win bonus (paid when the win is paid for)" name="winBonus" min="0" value={String(program.winBonus)} />
            <s-number-field label="Weekly bid streak bonus" name="streakBonus" min="0" value={String(program.streakBonus)} />
            <s-number-field label="Weeks in a row for the streak" name="streakWeeks" min="2" max="52" value={String(program.streakWeeks)} />
            <s-number-field label="Points expire after (months without activity, 0 = never)" name="expiryMonths" min="0" max="120" value={String(program.expiryMonths)} />
          </div>

          <s-heading>Tiers</s-heading>
          <s-paragraph>Name them for your store. A tier is reached by points earned over time (cashing in never lowers it).</s-paragraph>
          {[0, 1, 2].map((i) => (
            <div key={i} style={box}>
              <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
                <s-text-field label={`Tier ${i + 1} name`} name={`tier${i}Name`} value={t[i]?.name || ""} />
                <s-number-field label="Starts at points" name={`tier${i}Min`} min="0" value={String(i === 0 ? 0 : t[i]?.minPoints ?? "")} disabled={i === 0} />
                <s-number-field label="Points multiplier" name={`tier${i}Mult`} min="0.1" max="5" step="0.05" value={String(t[i]?.multiplier ?? 1)} />
              </div>
              <s-text-field label="Perk shown to customers" name={`tier${i}Perk`} value={t[i]?.perk || ""} />
            </div>
          ))}
          <div><s-button type="submit" variant="primary" disabled={busy}>Save</s-button></div>
        </Form>
      </s-section>

      {members.length ? (
        <s-section heading="Top members">
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
              <thead><tr>{["Customer", "Tier", "Points now", "Earned all time"].map((h) => (
                <th key={h} style={{ textAlign: "left", padding: "8px 6px", borderBottom: "1px solid #e3e3e3" }}>{h}</th>))}</tr></thead>
              <tbody>{members.map((m, i) => (
                <tr key={i}>
                  <td style={{ padding: "8px 6px" }}>{m.name || m.email || "Customer"}</td>
                  <td style={{ padding: "8px 6px" }}>{m.tier}</td>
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
