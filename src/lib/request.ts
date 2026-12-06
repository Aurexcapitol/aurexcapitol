import "server-only";

import { headers } from "next/headers";

/**
 * Client IP as seen by Nginx. In production Nginx sets X-Real-IP from the TCP
 * peer, so it cannot be spoofed by the client; X-Forwarded-For is a fallback.
 */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const raw = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? null;
  const ip = raw?.trim() ?? null;
  if (!ip) return null;
  // Accept plain IPv4/IPv6 only; anything else is dropped rather than stored.
  return /^[0-9a-fA-F:.]{2,45}$/.test(ip) ? ip : null;
}

export async function userAgent(): Promise<string | null> {
  const h = await headers();
  return h.get("user-agent")?.slice(0, 300) ?? null;
}
