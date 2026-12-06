import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { runDueProfits } from "@/features/engine/run";
import { serverEnv } from "@/lib/env";
import { log, serializeError } from "@/lib/log";

export const dynamic = "force-dynamic";

function authorised(req: NextRequest) {
  const secret = serverEnv().CRON_SECRET;
  const given = req.headers.get("x-cron-secret") ?? "";
  if (!secret || given.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(secret));
}

/**
 * External trigger for the 00:00 UTC batch (spec 2.13), e.g. a system cron:
 *   curl -fsS -X POST -H "x-cron-secret: $CRON_SECRET" https://host/api/cron/daily
 * Runs every due date in order; safe to call any number of times.
 */
export async function POST(req: NextRequest) {
  if (!authorised(req)) {
    return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  }
  try {
    const outcome = await runDueProfits("TIMER");
    return NextResponse.json(outcome, { status: outcome.blockedBy ? 500 : 200 });
  } catch (e) {
    log.error("cron.daily.failed", { err: serializeError(e) });
    return NextResponse.json({ error: "run failed" }, { status: 500 });
  }
}
