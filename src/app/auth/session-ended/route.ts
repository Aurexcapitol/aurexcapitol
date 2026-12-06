import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Where portal pages send a session whose account no longer has a profile
 * (deleted user, or a local `supabase db reset`). The token itself still
 * verifies, so the proxy would keep treating it as signed in; clear it here.
 * A request whose profile does exist is sent back to the dashboard, so this
 * cannot be used to sign someone out from another site.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (userId) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .maybeSingle();
    if (profile) return NextResponse.redirect(new URL("/dashboard", request.url));
    await supabase.auth.signOut({ scope: "local" });
  }

  return NextResponse.redirect(new URL("/login?notice=session-ended", request.url));
}
