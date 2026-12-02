// Answers that stay in memory until the data behind them changes, so shoppers browsing the store never wake the database.
//
// Every write to the database (any model except Session) bumps a "generation" number (see db.server.js). A cached answer
// is reused only while the generation it was read under is still current, so the first request after ANY change reads
// fresh data. Between changes nothing is read at all, however many shoppers are browsing, and Neon can sleep.
//
// Safety nets:
// - A write inside a transaction bumps the generation before the transaction commits, so the bump is repeated a moment
//   later (and once more after that). A read made in that gap is therefore replaced within seconds.
// - Every answer also has a maximum age, so even a change made outside this app (by hand in the database) shows up.
// - A fetch that was running while the generation changed is never reused.
// - Failed fetches are never cached.
//
// This memory belongs to ONE server process. The app runs as a single Render instance. If it is ever scaled to more
// than one instance, this must move to a shared store (for example Redis), or servers would show different answers.

let generation = 0;
const listeners = new Set();
const store = new Map();
const MAX_ENTRIES = 2000;

export function currentGeneration() {
  return generation;
}

function bump(model) {
  generation += 1;
  for (const fn of listeners) {
    try {
      fn(model);
    } catch (error) {
      console.error("[live-cache] listener failed:", error?.message || error);
    }
  }
}

// Called after a database write. `model` is the Prisma model name (e.g. "Auction"), or null when unknown.
export function dataChanged(model = null) {
  bump(model);
  // Writes inside a transaction become visible only when it commits: invalidate again shortly after.
  const later = (ms) => {
    const t = setTimeout(() => bump(model), ms);
    t.unref?.();
  };
  later(1500);
  later(8000);
}

// Listen for changes (e.g. the auction worker reschedules itself when an Auction changes). Returns an unsubscribe.
export function onDataChanged(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Share one answer until the data changes (or maxAgeMs passes). Concurrent callers share one fetch.
// maxAgeMs may be a function of the answer, e.g. to keep an empty answer only briefly.
export function cached(key, fn, { maxAgeMs = 6 * 60 * 60_000 } = {}) {
  const hit = store.get(key);
  if (hit && hit.gen === generation && (hit.pending || Date.now() - hit.at < hit.maxAgeMs)) return hit.promise;
  const entry = { gen: generation, at: Date.now(), pending: true, promise: null, maxAgeMs: 0 };
  entry.promise = Promise.resolve().then(fn);
  entry.promise.then(
    (value) => {
      entry.pending = false;
      entry.at = Date.now();
      entry.maxAgeMs = typeof maxAgeMs === "function" ? maxAgeMs(value) : maxAgeMs;
    },
    () => {
      if (store.get(key) === entry) store.delete(key);
    },
  );
  if (store.size >= MAX_ENTRIES) store.clear();
  store.set(key, entry);
  return entry.promise;
}

// Tests only.
export function liveCacheReset() {
  store.clear();
  listeners.clear();
  generation = 0;
}
