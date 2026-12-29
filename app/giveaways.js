// Giveaways from the live games page, as calendar items. Only the game, its prize and its times are used: never the
// list of people who entered.
import { clockLabel, dayIn } from "./calendar-core.js";

export const GAMES = { duck: "Duck Race", wheel: "Spin the Wheel", rumble: "Reef Rumble", lab: "The Mad Scientist", zombie: "Zombie Apocalypse", alien: "Alien Abduction" };
const text = (v, max) => String(v ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const time = (v) => (Number.isFinite(v) && v > 1.5e12 && v < 4.2e12 ? v : null);

export function giveawayItems(state, base, tz, now = Date.now()) {
  const items = [];
  const hm = (ms) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms));
  const at = (ms) => clockLabel(hm(ms));
  const item = (id, type, ms, rest) => ({
    id: "game-" + id, kind: "GIVEAWAY", title: `${GAMES[type] || "Live game"} giveaway`, start: dayIn(ms, tz), end: dayIn(ms, tz), at: hm(ms), time: at(ms),
    location: "", link: base, from: new Date(ms).toISOString(), to: new Date(ms + 1_800_000).toISOString(), ...rest,
  });
  const g = state?.game;
  const start = time(g?.startAt), close = time(g?.closeAt);
  if (start && close) {
    const prizes = (Array.isArray(g.prizes) ? g.prizes : []).map((p) => text(p, 100)).filter(Boolean);
    const open = !g.over && !state.run && now < close;
    const day = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", month: "long", day: "numeric" }).format(new Date(close));
    const photo = (Array.isArray(g.photos) ? g.photos : []).find((p) => /^[a-f0-9]{16}$/.test(p || ""));
    items.push(item(text(g.id, 40), g.type, start, {
      notes: [prizes.length ? `<b>Win: ${prizes.join(" or ")}</b>` : "", "", open ? `Free to enter. Entries close ${day} at ${at(close)}.` : "", `The game plays live at ${at(start)}.`].filter((l, i) => l || i === 1).join("\n"),
      prize: prizes.join(" or "), photo: photo ? `${base}/photo/${photo}.jpg` : "", ...(open ? { closes: new Date(close).toISOString(), closesText: `${day} at ${at(close)}` } : {}),
    }));
  }
  for (const p of Array.isArray(state?.past) ? state.past.slice(0, 40) : []) {
    const when = time(p?.at);
    if (!when || (g?.over && Math.abs(when - start) < 3_600_000)) continue; // the game still on the games page is already listed
    const winner = text(p.winner, 60), prize = text(p.prize, 100);
    items.push(item("past-" + when, p.type, when, { link: "", notes: [winner ? `Winner: ${winner}` : "", prize ? `Prize: ${prize}` : ""].filter(Boolean).join("\n") }));
  }
  return items;
}
