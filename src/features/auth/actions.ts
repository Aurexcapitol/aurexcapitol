"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { resendSignupEmail, sendPasswordResetEmail, signUpWithEmail } from "./auth-mail";
import { REFERRAL_COOKIE } from "./constants";
import {
  forgotPasswordSchema,
  loginSchema,
  referralCodeSchema,
  resetPasswordSchema,
  safeNext,
  signupSchema,
  totpCodeSchema,
  type FormState,
} from "./schemas";

const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";

async function limited(action: string, limit: number, windowMs: number) {
  const ip = (await clientIp()) ?? "unknown";
  return !rateLimit(`${action}:${ip}`, limit, windowMs).allowed;
}

/** Caps auth emails per address, whatever IPs the requests come from. */
function mailLimited(email: string) {
  return !rateLimit(`auth-mail:${email}`, 3, 15 * 60_000).allowed;
}

function fieldErrors(error: z.ZodError): FormState["fieldErrors"] {
  return z.flattenError(error).fieldErrors as FormState["fieldErrors"];
}

// ---------------------------------------------------------------------------
// Sign up
// ---------------------------------------------------------------------------
export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = {
    fullName: String(formData.get("fullName") ?? ""),
    email: String(formData.get("email") ?? ""),
  };
  if (await limited("signup", 5, 15 * 60_000)) return { message: TOO_MANY, values };

  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const cookieStore = await cookies();
  const refRaw = cookieStore.get(REFERRAL_COOKIE)?.value;
  const ref = refRaw ? referralCodeSchema.safeParse(refRaw) : null;

  const verifyPage = `/verify-email?email=${encodeURIComponent(parsed.data.email)}`;
  // Over the per-address cap: answer as if it worked (no email is sent).
  if (mailLimited(parsed.data.email)) redirect(verifyPage);

  // The account is created and the confirmation link emailed through our
  // SMTP (auth-mail.ts); Supabase itself sends nothing.
  const result = await signUpWithEmail({
    email: parsed.data.email,
    password: parsed.data.password,
    data: {
      full_name: parsed.data.fullName,
      ...(ref?.success ? { referral_code: ref.data } : {}),
    },
  });

  if (!result.ok) {
    // An already-confirmed address gets the same answer as a new one (no
    // account enumeration); it simply receives no email.
    if (result.code === "email_exists") redirect(verifyPage);
    if (result.code !== "weak_password") {
      log.error("auth.signup.failed", { code: result.code, error: result.message });
    }
    return {
      message:
        result.code === "weak_password"
          ? "That password is too weak or has appeared in a data breach. Choose another."
          : "We couldn't create your account. Please try again.",
      values,
    };
  }

  // Record the sign-up IP server-side (never trusted from the client) for
  // self-referral checks (spec 3.8). Only the first sign-up sets it: a repeat
  // sign-up of an unconfirmed address must not overwrite it.
  const userId = result.user.id;
  const ip = await clientIp();
  if (ip) {
    try {
      await createAdminClient()
        .from("profiles")
        .update({ registration_ip: ip })
        .eq("id", userId)
        .is("registration_ip", null);
    } catch {
      // Non-critical: never block sign-up on this.
    }
  }
  cookieStore.delete(REFERRAL_COOKIE);

  // Same message whether or not the email already existed (no account enumeration).
  redirect(verifyPage);
}

/** Re-sends the sign-up confirmation link. Same answer whether or not the account exists. */
export async function resendConfirmation(_prev: FormState, formData: FormData): Promise<FormState> {
  if (await limited("resend", 3, 15 * 60_000)) return { message: TOO_MANY };
  const parsed = forgotPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  if (!mailLimited(parsed.data.email)) await resendSignupEmail(parsed.data.email);
  return {
    ok: true,
    message: "If that address is waiting for confirmation, a new link is on its way.",
  };
}

// ---------------------------------------------------------------------------
// Log in / log out
// ---------------------------------------------------------------------------
export async function logIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: String(formData.get("email") ?? "") };
  if (await limited("login", 10, 15 * 60_000)) return { message: TOO_MANY, values };

  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { data: signedIn, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return {
      message:
        error.code === "email_not_confirmed"
          ? "Confirm your email address first. The link is in your inbox."
          : "Invalid email or password.",
      code: error.code === "email_not_confirmed" ? "unconfirmed" : undefined,
      values,
    };
  }

  // Staff and investors have separate areas: admins land on the console (and
  // must have an authenticator before they get there), investors never on it.
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", signedIn.user.id)
    .maybeSingle();
  const isAdmin = profile?.role === "ADMIN";
  const requested = safeNext(parsed.data.next, isAdmin ? "/admin" : "/dashboard");
  const next = isAdmin
    ? requested.startsWith("/admin")
      ? requested
      : "/admin"
    : requested.startsWith("/admin")
      ? "/dashboard"
      : requested;

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel === "aal1" && aal.nextLevel === "aal2") {
    redirect(`/mfa?next=${encodeURIComponent(next)}`);
  }
  if (isAdmin && aal?.currentLevel !== "aal2") {
    // Two-factor is mandatory for staff (spec 1.14): /mfa offers an emailed
    // code, or setting up an authenticator app.
    redirect(`/mfa?next=${encodeURIComponent(next)}`);
  }
  redirect(next);
}

export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ---------------------------------------------------------------------------
// Password reset
// ---------------------------------------------------------------------------
export async function requestPasswordReset(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (await limited("forgot", 5, 15 * 60_000)) return { message: TOO_MANY };

  const parsed = forgotPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  if (!mailLimited(parsed.data.email)) await sendPasswordResetEmail(parsed.data.email);

  // Always the same answer (no account enumeration).
  return {
    ok: true,
    message: "If an account exists for that email, a reset link is on its way.",
  };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { message: "Your reset link has expired. Request a new one." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return {
      message:
        error.code === "same_password"
          ? "Choose a password you haven't used here before."
          : error.code === "weak_password"
            ? "That password is too weak or has appeared in a data breach."
            : "We couldn't update your password. Request a new reset link.",
    };
  }
  redirect("/dashboard");
}

// ---------------------------------------------------------------------------
// TOTP two-factor (spec 1.10 optional for investors, 1.14 mandatory for admins)
// ---------------------------------------------------------------------------
async function markTotp(userId: string, enabled: boolean) {
  await createAdminClient().from("profiles").update({ totp_enabled: enabled }).eq("id", userId);
}

/** Completes the login challenge for a user who already has a verified factor. */
export async function verifyTotp(_prev: FormState, formData: FormData): Promise<FormState> {
  if (await limited("totp", 10, 10 * 60_000)) return { message: TOO_MANY };

  const parsed = totpCodeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: parsed.data.factorId,
    code: parsed.data.code,
  });
  if (error) return { fieldErrors: { code: ["That code didn't match. Try the newest one."] } };

  redirect(safeNext(parsed.data.next));
}

export type EnrollState = FormState & {
  factorId?: string;
  qrCode?: string;
  secret?: string;
};

/** Starts TOTP enrolment: returns the QR code and manual secret. */
export async function startTotpEnrollment(): Promise<EnrollState> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { message: "Please sign in again." };

  // Clear abandoned, never-verified factors so enrolment can be restarted.
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const f of factors?.all ?? []) {
    if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  if ((factors?.totp ?? []).some((f) => f.status === "verified")) {
    return { message: "Two-factor authentication is already enabled." };
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Authenticator app",
    issuer: publicEnv().NEXT_PUBLIC_APP_NAME,
  });
  if (error || !data) return { message: "Couldn't start two-factor setup. Please try again." };

  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

/** Confirms the first code from a newly enrolled factor. */
export async function confirmTotpEnrollment(
  _prev: EnrollState,
  formData: FormData,
): Promise<EnrollState> {
  if (await limited("totp", 10, 10 * 60_000)) return { ..._prev, message: TOO_MANY };

  const parsed = totpCodeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ..._prev, fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: parsed.data.factorId,
    code: parsed.data.code,
  });
  if (error) {
    return { ..._prev, fieldErrors: { code: ["That code didn't match. Try the newest one."] } };
  }

  const { data: claims } = await supabase.auth.getClaims();
  if (claims?.claims?.sub) await markTotp(claims.claims.sub, true);

  redirect(safeNext(parsed.data.next));
}

/** Removes TOTP. Requires an aal2 session; admins can never disable it. */
export async function disableTotp(): Promise<FormState> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const sub = claims?.claims?.sub;
  if (!sub) return { message: "Please sign in again." };
  if (claims.claims.aal !== "aal2") {
    return { message: "Verify with your authenticator code first." };
  }

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", sub).single();
  if (profile?.role === "ADMIN") {
    return { message: "Two-factor authentication is mandatory for admin accounts." };
  }

  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const f of factors?.totp ?? []) {
    const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
    if (error) return { message: "Couldn't disable two-factor authentication." };
  }
  await markTotp(sub, false);
  return { ok: true, message: "Two-factor authentication is off." };
}
