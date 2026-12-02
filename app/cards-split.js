import { OLDER_ENDED_DAYS, OLDER_ENDED_MAX } from "./cards-older.js";

// The product-card badges read every auction once and keep it in memory (see api.proxy.auction-cards.jsx).
// This splits that list into the three groups the cards use, for the current time, with the same limits the
// database queries used to apply:
//   active      - running or upcoming (ends later than now), newest created first, up to 250
//   endedRecent - ended in the last 3 days, latest ending first, up to 100
//   older       - ended 3 to OLDER_ENDED_DAYS days ago, latest ending first, up to OLDER_ENDED_MAX (only the fields the
//                 "this one has ended" entry needs)
export const DAY_MS = 24 * 60 * 60_000;
export const ENDED_WINDOW_MS = 3 * DAY_MS;
export const ACTIVE_MAX = 250;
export const ENDED_RECENT_MAX = 100;

const time = (d) => (d instanceof Date ? d.getTime() : new Date(d).getTime());

export function splitForCards(all, now) {
  const t = time(now);
  const active = all
    .filter((a) => time(a.endsAt) > t)
    .sort((a, b) => time(b.createdAt) - time(a.createdAt))
    .slice(0, ACTIVE_MAX);
  const endedRecent = all
    .filter((a) => time(a.endsAt) <= t && time(a.endsAt) > t - ENDED_WINDOW_MS)
    .sort((a, b) => time(b.endsAt) - time(a.endsAt))
    .slice(0, ENDED_RECENT_MAX);
  const older = all
    .filter((a) => time(a.endsAt) <= t - ENDED_WINDOW_MS && time(a.endsAt) > t - OLDER_ENDED_DAYS * DAY_MS)
    .sort((a, b) => time(b.endsAt) - time(a.endsAt))
    .slice(0, OLDER_ENDED_MAX)
    .map(({ productId, startsAt, endsAt }) => ({ productId, startsAt, endsAt }));
  return { active, endedRecent, older };
}
