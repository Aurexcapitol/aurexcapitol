// Content Security Policy and request-origin checks, used by src/proxy.ts.
// Pure functions so they can be unit tested.

/**
 * Pages served from the prerender cache (ISR / static). Their HTML is built
 * before any request exists, so it can't carry a per-request nonce: they get
 * the "static" policy. They show no account data.
 */
export function isPrerenderedPage(pathname: string) {
  return pathname === "/" || pathname === "/legal" || pathname.startsWith("/legal/");
}

function supabaseOrigins(supabaseUrl: string | undefined) {
  if (!supabaseUrl) return { http: "", ws: "" };
  try {
    const u = new URL(supabaseUrl);
    return { http: u.origin, ws: `${u.protocol === "https:" ? "wss:" : "ws:"}//${u.host}` };
  } catch {
    return { http: "", ws: "" };
  }
}

export type CspOptions = {
  /** Per-request nonce. Omit for prerendered pages. */
  nonce?: string;
  /** 'sha256-…' sources for our own fixed inline scripts (nonce policy only). */
  inlineHashes?: string[];
  supabaseUrl?: string;
  dev?: boolean;
  /** Add upgrade-insecure-requests (only when the site itself is served over HTTPS). */
  https?: boolean;
};

export function buildCsp({
  nonce,
  inlineHashes = [],
  supabaseUrl,
  dev = false,
  https = !dev,
}: CspOptions) {
  const sb = supabaseOrigins(supabaseUrl);
  // With a nonce, 'strict-dynamic' lets Next's own bundles load further chunks
  // and makes browsers ignore the 'self' fallback. Without one (prerendered
  // pages), Next's inline RSC payload scripts need 'unsafe-inline'.
  // Hashes are only added next to a nonce: browsers ignore 'unsafe-inline'
  // as soon as a hash or nonce is present.
  const script = nonce
    ? ["'self'", `'nonce-${nonce}'`, ...inlineHashes.map((h) => `'${h}'`), "'strict-dynamic'"].join(
        " ",
      )
    : "'self' 'unsafe-inline'";
  const directives: Record<string, string> = {
    "default-src": "'self'",
    "script-src": `${script}${dev ? " 'unsafe-eval'" : ""}`,
    // React style={} attributes (progress bars, charts) need inline styles.
    "style-src": "'self' 'unsafe-inline'",
    // Signed storage URLs (KYC, ticket attachments) and the TOTP QR data URI.
    "img-src": `'self' data: blob:${sb.http ? ` ${sb.http}` : ""}`,
    "font-src": "'self'",
    // Supabase REST, Auth and Realtime (notification bell).
    "connect-src": `'self'${sb.http ? ` ${sb.http} ${sb.ws}` : ""}`,
    "media-src": "'none'",
    "object-src": "'none'",
    "frame-src": "'none'",
    "worker-src": "'self'",
    "manifest-src": "'self'",
    "base-uri": "'self'",
    "form-action": "'self'",
    "frame-ancestors": "'none'",
  };
  const parts = Object.entries(directives).map(([k, v]) => `${k} ${v}`);
  if (https) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

/** 128 random bits, base64. */
export function makeNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF check for state-changing requests to pages (server actions, form
 * posts). Next already rejects a mismatching Origin on server actions but lets
 * a request with no Origin through; this closes that gap. Browsers always send
 * Origin and Sec-Fetch-Site on POST, so legitimate traffic is unaffected.
 */
export function isCrossSiteWrite(req: {
  method: string;
  host: string | null;
  origin: string | null;
  secFetchSite: string | null;
}) {
  if (SAFE_METHODS.has(req.method.toUpperCase())) return false;
  if (req.secFetchSite && req.secFetchSite !== "same-origin") return true;
  if (!req.origin) return true;
  try {
    return new URL(req.origin).host !== req.host;
  } catch {
    return true;
  }
}

/** CSP hash source for an inline script body ("sha256-<base64>"). */
export async function scriptHash(body: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  return `sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`;
}
