import "server-only";

import { log, serializeError } from "@/lib/log";
import { runDueProfits } from "./run";

const CHECK_MS = 60_000;

declare global {
  var __aurexEngineTimer: ReturnType<typeof setInterval> | undefined;
}

/**
 * Startup catch-up plus a once-a-minute check for the single long-running
 * Node server (spec 2.13). A minute after 00:00 UTC the new date is due and
 * runs; every other check finds nothing to do. An external cron hitting
 * /api/cron/daily is a second, independent trigger: runs are idempotent.
 */
export function startEngineScheduler() {
  if (globalThis.__aurexEngineTimer) return;
  const tick = (trigger: "TIMER" | "CATCHUP") =>
    runDueProfits(trigger).catch((e: unknown) =>
      log.error("engine.tick.failed", { err: serializeError(e) }),
    );
  const timer = setInterval(() => void tick("TIMER"), CHECK_MS);
  timer.unref?.();
  globalThis.__aurexEngineTimer = timer;
  void tick("CATCHUP");
}
