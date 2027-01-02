import { connectionCount } from "../live-hub.server";
import { selfTestStatus } from "../self-test.server";

// /healthz        -> quick "the server is up" check (never touches the database).
// /healthz?deep=1 -> also checks the auction worker, overdue auctions, the self-test and email failures.
//                    It never touches the database either: the worker leaves its findings in memory after every pass, so
//                    an uptime monitor can ping every 5 minutes while the database sleeps (Neon bills by the minute).
export const loader = async ({ request }) => {
  const deep = new URL(request.url).searchParams.get("deep") === "1";
  if (!deep) return Response.json({ ok: true, service: "hellfire-auctions" });

  const problems = [...(globalThis.__HF_DB_PROBLEMS__ || [])];
  // The worker sleeps until the next thing that is due (up to 6 hours), so it is stuck only when its own alarm has passed.
  const lastTick = globalThis.__HF_LAST_TICK__ || 0;
  const dueAt = globalThis.__HF_WORKER_DUE__ || 0;
  if (dueAt && Date.now() - dueAt > 15 * 60_000) problems.push("auction worker is more than 15 minutes late");
  // The self-test runs on the worker's passes, so it can be just as quiet. Only a failure counts.
  const robot = selfTestStatus();
  if (robot.ok === false) problems.push(`self-test failing: ${robot.failures.slice(0, 3).join("; ")}`);
  const fails = globalThis.__HF_EMAIL_FAILS__ || 0;
  if (fails >= 5) problems.push(`${fails} email sends failed in a row`);

  // The details help when something looks wrong: how long ago the worker last finished a pass, how many shoppers are
  // on the live connection, how long the server has been up, and which version is running.
  return Response.json(
    {
      ok: problems.length === 0,
      problems,
      workerAgeSeconds: lastTick ? Math.round((Date.now() - lastTick) / 1000) : null,
      liveViewers: connectionCount(),
      uptimeSeconds: Math.round(process.uptime()),
      version: (process.env.RENDER_GIT_COMMIT || "").slice(0, 7) || null,
      selfTest: robot.at ? { ok: robot.ok, ageSeconds: Math.round((Date.now() - robot.at) / 1000), checks: robot.checks, ms: robot.ms, failures: robot.failures } : null,
    },
    { status: problems.length ? 503 : 200 },
  );
};
