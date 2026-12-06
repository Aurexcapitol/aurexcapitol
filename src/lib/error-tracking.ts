import "server-only";

import { log, serializeError } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";

// Server error tracking (B11): every unhandled server error is logged as
// structured JSON and, at most once per fingerprint every 15 minutes (and 20
// per hour overall), raised as an APP_ERROR admin alert, which the outbox
// worker relays to the Telegram admin chat and the console lists under
// Activity > System alerts.

const WINDOW_MS = 15 * 60_000;
const HOURLY_CAP = 20;
const seen = new Map<string, number>();
let hour = { start: 0, count: 0 };

export function fingerprint(message: string, where: string) {
  // Ids, numbers and hex strings vary between occurrences of the same bug.
  const norm = message
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, "<id>")
    .replace(/\b[0-9a-f]{16,}\b/gi, "<hex>")
    .replace(/\d+/g, "<n>")
    .slice(0, 160);
  return `${where}|${norm}`;
}

function shouldAlert(key: string, now: number) {
  if (now - hour.start > 3_600_000) hour = { start: now, count: 0 };
  const last = seen.get(key);
  if (last !== undefined && now - last < WINDOW_MS) return false;
  if (hour.count >= HOURLY_CAP) return false;
  seen.set(key, now);
  hour.count += 1;
  if (seen.size > 500) {
    for (const [k, t] of seen) if (now - t > WINDOW_MS) seen.delete(k);
  }
  return true;
}

export async function reportServerError(
  error: unknown,
  context: { where: string; path?: string; method?: string; kind?: string },
) {
  const err = serializeError(error);
  log.error("server.error", { ...context, err });

  if (!process.env.SUPABASE_SECRET_KEY && !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  if (!shouldAlert(fingerprint(err.message, context.where), Date.now())) return;
  try {
    await createAdminClient()
      .from("admin_alerts")
      .insert({
        kind: "APP_ERROR",
        payload: {
          where: context.where,
          path: context.path ?? null,
          method: context.method ?? null,
          error: err.message.slice(0, 300),
          digest: "digest" in err ? err.digest : null,
        },
      });
  } catch (e) {
    log.warn("server.error.alert_failed", { err: serializeError(e) });
  }
}
