import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  ADMIN_EMAIL_MFA_COOKIE,
  REFERRAL_COOKIE,
  REFERRAL_COOKIE_MAX_AGE,
} from "@/features/auth/constants";
import { THEME_BOOT_SCRIPT } from "@/components/theme/theme-script";
import {
  buildCsp,
  isCrossSiteWrite,
  isPrerenderedPage,
  makeNonce,
  scriptHash,
} from "@/lib/security";

// Our only inline script (theme before first paint), allowed by its hash.
const inlineHashes = scriptHash(THEME_BOOT_SCRIPT).then((h) => [h]);

/**
 * Runs before every page request (static assets and /api excluded):
 *  1. Refreshes the Supabase session cookie.
 *  2. Captures `?ref=CODE` into a 30-day first-touch cookie (spec 3.8).
 *  3. Optimistic route protection: signed-out users -> /login; users with a
 *     TOTP factor who have not completed the challenge -> /mfa.
 *  4. Hardening (B11): rejects cross-site writes, sets a per-request nonce
 *     Content Security Policy and marks every dynamic response no-store.
 * Authoritative checks (role, aal2 for admins) happen again in server layouts
 * and in the database via RLS.
 */
export async function proxy(request: NextRequest) {
  if (
    isCrossSiteWrite({
      method: request.method,
      host: request.headers.get("x-forwarded-host") ?? request.headers.get("host"),
      origin: request.headers.get("origin"),
      secFetchSite: request.headers.get("sec-fetch-site"),
    })
  ) {
    return new NextResponse("Cross-site request blocked.", {
      status: 403,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return await secure(request, response);

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Do not run code between createServerClient and getClaims: it refreshes the session.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);

  const { pathname, searchParams } = request.nextUrl;

  const ref = searchParams.get("ref");
  if (ref && /^[A-Za-z0-9]{6,12}$/.test(ref) && !request.cookies.has(REFERRAL_COOKIE)) {
    response.cookies.set(REFERRAL_COOKIE, ref.toUpperCase(), {
      maxAge: REFERRAL_COOKIE_MAX_AGE,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
  }

  const isProtected = pathname.startsWith("/dashboard") || pathname.startsWith("/admin");
  const isGuestOnly = pathname === "/login" || pathname === "/signup";

  if (isProtected && !signedIn) {
    return redirectKeepingCookies(request, response, "/login", pathname);
  }

  if (isProtected && signedIn) {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    // An admin session that passed an emailed code is not sent to the
    // authenticator prompt. The cookie is only a hint; the database decides.
    const emailVerified =
      request.cookies.get(ADMIN_EMAIL_MFA_COOKIE)?.value === data?.claims?.session_id;
    if (aal && aal.currentLevel === "aal1" && aal.nextLevel === "aal2" && !emailVerified) {
      return redirectKeepingCookies(request, response, "/mfa", pathname);
    }
  }

  if (isGuestOnly && signedIn) {
    return redirectKeepingCookies(request, response, "/dashboard");
  }

  return await secure(request, response);
}

/**
 * Rebuilds the pass-through response with the CSP on both the request (Next
 * reads the nonce from it and stamps its own scripts) and the response, and
 * carries over any refreshed session cookies.
 */
async function secure(request: NextRequest, from: NextResponse) {
  const dev = process.env.NODE_ENV === "development";
  const prerendered = isPrerenderedPage(request.nextUrl.pathname);
  const nonce = prerendered ? undefined : makeNonce();
  const csp = buildCsp({
    nonce,
    inlineHashes: await inlineHashes,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    dev,
    https: (process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("https://"),
  });

  const headers = new Headers(request.headers);
  if (nonce) {
    headers.set("x-nonce", nonce);
    headers.set("Content-Security-Policy", csp);
  }
  const response = NextResponse.next({ request: { headers } });
  for (const cookie of from.cookies.getAll()) response.cookies.set(cookie);
  response.headers.set("Content-Security-Policy", csp);
  // Account pages, auth flows and their RSC payloads are never cacheable (spec 3.11).
  if (!prerendered) response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

function redirectKeepingCookies(
  request: NextRequest,
  from: NextResponse,
  to: string,
  next?: string,
) {
  const target = new URL(to, request.url);
  if (next) target.searchParams.set("next", next);
  const redirect = NextResponse.redirect(target);
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  redirect.headers.set("Cache-Control", "private, no-store, max-age=0");
  return redirect;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|api/|favicon.ico|manifest.webmanifest|sw.js|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
