import { NextResponse, type NextRequest } from "next/server";
import { log } from "@/lib/log";
import { clientIp } from "@/lib/request";
import { rateLimit } from "@/lib/rate-limit";
import { isCrossSiteWrite } from "@/lib/security";

export const dynamic = "force-dynamic";

const MAX_BYTES = 4096;

/**
 * Receives errors caught by the browser-side error boundaries (sent with
 * navigator.sendBeacon) and writes them to the structured log. Same-origin
 * only, size-capped and rate-limited per IP; nothing is stored or relayed.
 */
export async function POST(request: NextRequest) {
  const blocked = isCrossSiteWrite({
    method: "POST",
    host: request.headers.get("x-forwarded-host") ?? request.headers.get("host"),
    origin: request.headers.get("origin"),
    secFetchSite: request.headers.get("sec-fetch-site"),
  });
  if (blocked) return new NextResponse(null, { status: 403 });

  const ip = (await clientIp()) ?? "unknown";
  if (!rateLimit(`client-errors:${ip}`, 20, 10 * 60_000).allowed) {
    return new NextResponse(null, { status: 429 });
  }

  const text = await request.text();
  if (text.length > MAX_BYTES) return new NextResponse(null, { status: 413 });
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      body = parsed as Record<string, unknown>;
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const str = (k: string, max: number) =>
    typeof body[k] === "string" ? (body[k] as string).slice(0, max) : undefined;

  log.warn("client.error", {
    message: str("message", 300),
    digest: str("digest", 64),
    path: str("path", 200),
    boundary: str("boundary", 40),
    ua: request.headers.get("user-agent")?.slice(0, 160),
  });
  return new NextResponse(null, { status: 204 });
}
