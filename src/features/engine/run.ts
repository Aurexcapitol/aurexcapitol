import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { kickOutbox } from "@/features/notifications/kick";
import { log } from "@/lib/log";

// Drives the B4 daily engine (migration 1700). All money logic, locking and
// idempotency live in run_daily_profits(); this only decides which dates to
// run. Dates run oldest first, one transaction each, and the loop stops at the
// first FAILED date so later days are never applied before it (an admin
// retries that date from the console).

export type Trigger = "TIMER" | "CATCHUP";
export type RunOutcome = {
  ran: { date: string; status: string; error?: string }[];
  blockedBy: string | null;
};

let inFlight: Promise<RunOutcome> | null = null;

export function runDueProfits(trigger: Trigger): Promise<RunOutcome> {
  // One loop per process; the database lock also serialises across processes.
  inFlight ??= drive(trigger).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function drive(trigger: Trigger): Promise<RunOutcome> {
  const db = createAdminClient();
  const outcome: RunOutcome = { ran: [], blockedBy: null };
  const { data: due, error } = await db.rpc("profit_runs_due");
  if (error) throw new Error(`profit_runs_due failed: ${error.message}`);

  for (const d of due ?? []) {
    if (d.failed) {
      outcome.blockedBy = d.run_date;
      break;
    }
    const { data, error: runError } = await db.rpc("run_daily_profits", {
      p_run_date: d.run_date,
      p_trigger: trigger,
    });
    if (runError) throw new Error(`run_daily_profits(${d.run_date}) failed: ${runError.message}`);
    const r = (data ?? {}) as { status?: string; error?: string };
    outcome.ran.push({ date: d.run_date, status: r.status ?? "UNKNOWN", error: r.error });
    if (r.status === "FAILED") {
      outcome.blockedBy = d.run_date;
      break;
    }
  }
  if (outcome.ran.length) {
    log.info("engine.ran", { trigger, runs: outcome.ran });
    kickOutbox();
  }
  return outcome;
}
