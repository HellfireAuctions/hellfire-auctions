// Reads the live games page so its giveaways land on the store calendar by themselves.
// GIVEAWAY_PAGES can add stores: "shop.myshopify.com=https://their.page/games, ..."
import { giveawayItems } from "./giveaways.js";

const PAGES = new Map(
  ("onlyultrafrags.myshopify.com=https://live.hellfirefrags.com/games," + String(process.env.GIVEAWAY_PAGES || ""))
    .split(",").map((s) => s.trim().split("=")).filter(([shop, url]) => shop && /^https:\/\//.test(url || "")).map(([shop, url]) => [shop.toLowerCase(), url.replace(/\/$/, "")]),
);
export const giveawayPage = (shop) => PAGES.get(String(shop || "").toLowerCase()) || null;

const FRESH_MS = 60_000;
const WAIT_MS = 2500;
const memory = new Map(); // shop -> { at, state, busy }

// The last answer is kept: if the games page can't be reached, the calendar still opens and shows what it knew.
async function read(shop, base) {
  const hit = memory.get(shop) || { at: 0, state: null, busy: null };
  memory.set(shop, hit);
  if (Date.now() - hit.at < FRESH_MS) return hit.state;
  hit.busy ||= fetch(`${base}/api/state?v=0`, { signal: AbortSignal.timeout(WAIT_MS), headers: { accept: "application/json" } })
    .then(async (res) => {
      if (!res.ok) throw new Error("status " + res.status);
      const s = await res.json();
      hit.state = { game: s.game, past: s.past, run: Boolean(s.run) }; // the names of the people who entered are not kept
    })
    .then(() => { hit.at = Date.now(); }, (error) => {
      console.error("[calendar] giveaways could not be read:", error?.message || error);
      hit.at = Date.now() - FRESH_MS + 10_000; // try again in 10 seconds
    })
    .finally(() => { hit.busy = null; });
  await hit.busy;
  return hit.state;
}

export async function giveawaysFor(shop, tz, now = Date.now()) {
  const base = giveawayPage(shop);
  if (!base) return [];
  try {
    return giveawayItems(await read(shop, base), base, tz, now);
  } catch (error) {
    console.error("[calendar] giveaways skipped:", error?.message || error);
    return [];
  }
}
