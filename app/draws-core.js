// Simple giveaways for every store: Spin the Wheel and the Duck Race. The pure rules (no database, no Shopify).
// (The games on Hellfire Frags' own games page are a separate thing: see giveaways.js.)
import { addDays, dayIn, localToUtc, validDay, validTime } from "./calendar-core.js";

export const DRAW_GAMES = { WHEEL: "Spin the Wheel", DUCK: "Duck Race" };
export const RACE_SECONDS = [15, 30, 60];
export const WHEEL_SECONDS = 9;
export const MAX_NAMES = 2000;
export const MAX_WINNERS = 10;
export const COUNTDOWN_MS = 8000; // from the draw to the start, so every open page has time to load the result
export const GAPS = [0, 5, 10, 15, 30, 60, 120, 1440]; // minutes from "entries close" to "the game plays"

const line = (v, max) => String(v ?? "").replace(/[\p{Cc}\p{Cf}<>]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();

/** Pasted names: one per line, or all on one line with commas. The same name twice is two chances. */
export function readNames(text) {
  const raw = String(text ?? "");
  const rows = raw.split(/\r\n?|\n/).map((r) => r.trim()).filter(Boolean);
  const parts = rows.length === 1 && /[,;\t]/.test(rows[0]) ? rows[0].split(/[,;\t]/) : rows;
  return parts.map((p) => line(p, 40)).filter(Boolean).slice(0, MAX_NAMES + 1);
}

/** What other shoppers see: a first name and one letter. Never an email or a full last name. */
export function publicName({ firstName, lastName, id } = {}) {
  const first = line(firstName, 24).replace(/\S*@\S*/g, "").trim(), last = line(lastName, 24).replace(/\S*@\S*/g, "").trim();
  if (first) return last ? `${first} ${[...last][0].toUpperCase()}.` : first;
  if (last) return `${[...last][0].toUpperCase()}.`;
  return "#" + String(id || "").replace(/\D/g, "").slice(-4).padStart(4, "0");
}

const whole = (v, lo, hi, or) => { const n = Math.round(Number(v)); return Number.isFinite(n) && String(v ?? "").trim() !== "" ? Math.min(hi, Math.max(lo, n)) : or; };
const seconds = (game, v) => (game === "WHEEL" ? WHEEL_SECONDS : RACE_SECONDS.includes(Number(v)) ? Number(v) : 30);

/** The store owner's form for a giveaway shoppers enter. Days and times are the store's own clock. */
export function readGiveaway(input, tz, now = Date.now()) {
  const game = DRAW_GAMES[input?.game] ? input.game : null;
  if (!game) return { error: "Pick the wheel or the duck race." };
  const prize = line(input.prize, 100);
  if (!prize) return { error: "What can they win? Fill in the prize." };
  const day = validDay(input.closeDay), time = validTime(input.closeTime);
  if (!day || !time) return { error: "Pick the day and time entries close." };
  const closesAt = localToUtc(day, time, tz);
  if (!(closesAt?.getTime() > now)) return { error: "Entries have to close at a time that is still ahead." };
  if (closesAt.getTime() > now + 180 * 864e5) return { error: "Pick a closing time within the next 6 months." };
  const gap = GAPS.includes(Number(input.gap)) ? Number(input.gap) : 5;
  const names = readNames(input.names);
  if (names.length > MAX_NAMES) return { error: `A giveaway holds up to ${MAX_NAMES.toLocaleString("en-US")} names.` };
  return {
    giveaway: {
      game, prize, names, title: line(input.title, 80) || null, details: String(input.details ?? "").replace(/[<>]/g, "").trim().slice(0, 1500) || null,
      winners: whole(input.winners, 1, MAX_WINNERS, 1), seconds: seconds(game, input.seconds),
      closesAt, playsAt: new Date(closesAt.getTime() + gap * 60_000),
      mediaId: /^gid:\/\/shopify\/(MediaImage|Video)\/\d+$/.test(input.mediaId || "") ? input.mediaId : null,
    },
  };
}

/** A quick draw from a pasted list, run on the owner's own screen. */
export function readQuick(input) {
  const game = DRAW_GAMES[input?.game] ? input.game : null;
  if (!game) return { error: "Pick the wheel or the duck race." };
  const names = readNames(input.names);
  if (names.length < 2) return { error: "Type or paste at least 2 names, one on each line." };
  if (names.length > MAX_NAMES) return { error: `A draw holds up to ${MAX_NAMES.toLocaleString("en-US")} names.` };
  return { giveaway: { game, names, prize: line(input.prize, 100), winners: whole(input.winners, 1, Math.min(MAX_WINNERS, names.length), 1), seconds: seconds(game, input.seconds) } };
}

/** A fair shuffle (Fisher-Yates). `rnd(n)` gives a whole number from 0 up to n - 1, every one equally likely. */
export function shuffle(list, rnd) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Everybody in it, each with a key that never changes: pasted names first, then the shoppers who entered. */
export const entrantsOf = (g, entries = []) => [
  ...(Array.isArray(g.names) ? g.names : []).map((name, i) => ({ key: "n" + i, name })),
  ...entries.map((e) => ({ key: e.id, name: e.name, customerId: e.customerId })),
];

/** The winners: the first ones home, skipping anyone the owner passed over. */
export const winnerKeys = (result, count) => (result?.order || []).filter((k) => !(result.passed || []).includes(k)).slice(0, count);

/** How long everything takes, in milliseconds. The wheel spins once for each winner; the ducks race once. */
export function timing(game, secs, winners) {
  const run = secs * 1000;
  if (game === "WHEEL") return { run, gap: 4000, total: winners * (run + 4000) };
  return { run, gap: 4500, total: run + 4500 };
}

export function phaseOf(g, now = Date.now()) {
  if (g.drawnAt) return now < new Date(g.startsAt).getTime() + timing(g.game, g.seconds, g.count || 1).total ? "PLAYING" : "DONE";
  if (g.closesAt && now < new Date(g.closesAt).getTime()) return "OPEN";
  return "CLOSED"; // entries are closed and the game is about to play
}

/** What a page needs to draw the game. `order` is only there once the draw is done, as places in `names`. */
export function drawState(g, entrants, { customerId = null, now = Date.now() } = {}) {
  const done = Boolean(g.drawnAt);
  const inIt = done ? new Set(g.result?.order || []) : null;
  const list = inIt ? entrants.filter((e) => inIt.has(e.key)) : entrants;
  const place = new Map(list.map((e, i) => [e.key, i]));
  const count = Math.min(g.winners, list.length);
  const me = customerId ? list.findIndex((e) => e.customerId && e.customerId === String(customerId)) : -1;
  return {
    id: g.id, game: g.game, prize: g.prize || "", title: g.title || "", details: g.details || "", winners: g.winners, seconds: g.seconds,
    phase: phaseOf({ ...g, count }, now), now,
    closesAt: g.closesAt ? new Date(g.closesAt).getTime() : null, playsAt: g.playsAt ? new Date(g.playsAt).getTime() : null,
    names: list.map((e) => e.name), me, full: entrants.length >= MAX_NAMES,
    ...(done ? {
      order: (g.result?.order || []).map((k) => place.get(k)).filter((i) => i != null), seed: g.result?.seed || 1, startsAt: new Date(g.startsAt).getTime(),
      timing: timing(g.game, g.seconds, count), count,
      // A prize passed on to the next in line after the game: these are who has it now.
      final: winnerKeys(g.result, count).map((k) => place.get(k)).filter((i) => i != null),
    } : {}),
  };
}

/** Giveaways as calendar items (same shape as the ones in giveaways.js). */
export function drawCalendarItems(list, tz, media = new Map(), path = "/apps/hellfire-auctions/giveaway") {
  const hm = (d) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  const clock = (d) => new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(d);
  return list.filter((g) => g.playsAt).map((g) => {
    const at = new Date(g.playsAt), close = new Date(g.closesAt), day = dayIn(at, tz);
    return {
      id: "draw-" + g.id, kind: "GIVEAWAY", title: g.title || `${DRAW_GAMES[g.game]} giveaway`, start: day, end: day, at: hm(at), time: clock(at), location: "",
      link: `${path}?g=${g.id}`, from: at.toISOString(), to: new Date(at.getTime() + 30 * 60_000).toISOString(),
      notes: g.drawnAt ? (g.won || []).map((n) => `🏆 ${n}`).join("\n") : g.details || "", prize: g.prize, photo: media.get(g.mediaId)?.media || "",
      ...(g.drawnAt ? {} : { closes: close.toISOString(), closesText: `${new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", month: "long", day: "numeric" }).format(close)} at ${clock(close)}` }),
    };
  });
}

/** The form starts filled in: entries close tomorrow at 8 in the evening. */
export const firstTimes = (tz, now = new Date()) => ({ closeDay: addDays(dayIn(now, tz), 1), closeTime: "20:00" });
