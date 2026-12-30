import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { csvCell } from "../sales-export";
import { getProgram } from "../rewards.server";
import { pointsValue, tierFor, tierProgress } from "../rewards-core";
import { shopCurrency } from "../currency.server";
import { rewardsAllowed } from "../rewards-shopify.server";

// Admin-only: every rewards member as a CSV for Excel or Google Sheets. The store's own data, always downloadable.
export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  if (!rewardsAllowed(shop)) throw new Response("Not found", { status: 404 });
  const program = await getProgram(shop);
  const members = await prisma.rewardsMember.findMany({ where: { shop }, orderBy: { lifetimeSpend: "desc" }, take: 50000 });
  const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
  const code = await shopCurrency(shop);
  const unit = code === "USD" ? "$" : code;
  const header = [
    "Name", "Email", "Tier", "Points now", `Points worth (${unit})`, "Points earned all time", `Spent all time (${unit})`,
    "Level progress (points)", "Birthday (MM-DD)", "Referral code", "Joined", "Last activity",
  ];
  const rows = members.map((m) => {
    const progress = tierProgress(m.lifetimeSpend, m.tierBonus, program);
    return [
      m.name || "", m.email || "", tierFor(progress, program.tiers).tier.name, m.points, pointsValue(m.points, program).toFixed(2),
      m.lifetimePoints, Number(m.lifetimeSpend || 0).toFixed(2), Math.floor(progress * program.pointsPerDollar),
      m.birthday || "", m.referralCode || "", day(m.createdAt), day(m.lastActivityAt),
    ];
  });
  const csv = [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rewards-members-${day(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
};
