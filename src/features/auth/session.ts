import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type SessionUser = {
  id: string;
  email: string | null;
  aal: "aal1" | "aal2";
};

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  role: "INVESTOR" | "ADMIN";
  referral_code: string;
  kyc_status: "NOT_SUBMITTED" | "PENDING" | "APPROVED" | "REJECTED";
  totp_enabled: boolean;
};

/** Verified claims for the current request (deduplicated per request). */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const claims = data.claims;
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    aal: claims.aal === "aal2" ? "aal2" : "aal1",
  };
});

export const getProfile = cache(async (): Promise<Profile | null> => {
  const user = await getSessionUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, referral_code, kyc_status, totp_enabled")
    .eq("id", user.id)
    .single();
  return (data as Profile | null) ?? null;
});

/** Signed-in user or redirect to /login. Use in investor layouts and actions. */
export async function requireUser(next = "/dashboard"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/**
 * Admin role AND a TOTP-verified session (spec 1.14). Admins without a TOTP
 * factor are sent to enrol one; admins with a factor are sent to the challenge.
 */
export async function requireAdmin(
  next = "/admin",
): Promise<{ user: SessionUser; profile: Profile }> {
  const user = await requireUser(next);
  const profile = await getProfile();
  if (!profile || profile.role !== "ADMIN") redirect("/dashboard");

  if (user.aal !== "aal2") {
    const supabase = await createClient();
    const { data } = await supabase.auth.mfa.listFactors();
    const hasTotp = (data?.totp ?? []).some((f) => f.status === "verified");
    redirect(`${hasTotp ? "/mfa" : "/mfa/setup"}?next=${encodeURIComponent(next)}`);
  }
  return { user, profile };
}
