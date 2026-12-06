import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const startedAt = new Date().toISOString();

/**
 * Liveness + dependency check used by the deploy script (spec 4.1): a non-200
 * response after `pm2 reload` triggers an automatic rollback.
 * The DB probe reads the single system_settings row through PostgREST with
 * the anon key, which exercises the API, the database and the grants together.
 */
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  let db: "ok" | "unreachable" | "not_configured" = "not_configured";
  if (url && key) {
    try {
      const res = await fetch(`${url}/rest/v1/system_settings?select=id&limit=1`, {
        // New sb_publishable_ keys go in `apikey` only; they are not JWTs.
        headers: { apikey: key },
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      });
      const rows: unknown = res.ok ? await res.json() : null;
      db = Array.isArray(rows) && rows.length === 1 ? "ok" : "unreachable";
    } catch {
      db = "unreachable";
    }
  }

  const healthy = db === "ok";
  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      db,
      version: process.env.APP_VERSION ?? "dev",
      startedAt,
      time: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
