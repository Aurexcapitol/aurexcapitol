"use server";

import { randomInt } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { renderEmail } from "@/features/notifications/email-templates";
import { sendEmailNow } from "@/features/notifications/outbox";
import { publicEnv, serverEnv } from "@/lib/env";
import { log, serializeError } from "@/lib/log";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ADMIN_EMAIL_MFA_COOKIE, ADMIN_EMAIL_MFA_MAX_AGE } from "./constants";
import { maskEmail } from "./mask";
import { safeNext, type FormState } from "./schemas";

// Admin second factor by email (alternative to the authenticator app).
// The code always goes to the single operator inbox in ADMIN_OTP_EMAIL and is
// bound to the current Supabase session; the database does the bookkeeping
// (public.mfa_email_otp_issue / _verify) and public.is_admin() honours it.

const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";
const dbMessage = (m: string | undefined) =>
  m && /^AX\d{3}: /.test(m) ? m.slice(7) : "Something went wrong. Please try again.";

async function adminSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const c = data?.claims;
  const sessionId = typeof c?.session_id === "string" ? c.session_id : null;
  if (!c?.sub || !sessionId) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, email")
    .eq("id", c.sub)
    .maybeSingle();
  if (profile?.role !== "ADMIN") return null;
  return { userId: c.sub, sessionId, email: profile.email };
}

export async function sendAdminEmailCode(): Promise<FormState> {
  const ip = await clientIp();
  if (!rateLimit(`admin-otp-send:${ip ?? "unknown"}`, 6, 15 * 60_000).allowed) {
    return { message: TOO_MANY };
  }
  const who = await adminSession();
  if (!who) return { message: "Email codes are only for admin sign-in. Please sign in again." };

  const to = serverEnv().ADMIN_OTP_EMAIL;
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { error } = await createAdminClient().rpc("mfa_email_otp_issue", {
    p_user_id: who.userId,
    p_session_id: who.sessionId,
    p_code: code,
    p_sent_to: to,
  });
  if (error) return { message: dbMessage(error.message) };

  const { NEXT_PUBLIC_APP_URL: appUrl, NEXT_PUBLIC_APP_NAME: appName } = publicEnv();
  const mail = renderEmail(
    "admin_signin_code",
    { code, account: who.email, ip, at: new Date().toISOString() },
    { appUrl, appName },
  );
  try {
    const sent = await sendEmailNow({ to, ...mail });
    if (!sent) {
      log.warn("admin.otp.smtp_missing", { userId: who.userId });
      return {
        message:
          "Email isn't set up on the server yet, so codes can't be sent. Use your authenticator app.",
      };
    }
  } catch (e) {
    log.error("admin.otp.send_failed", { userId: who.userId, err: serializeError(e) });
    return { message: "We couldn't send the code. Try again in a minute." };
  }

  log.info("admin.otp.sent", { userId: who.userId });
  return { ok: true, message: `Code sent to ${maskEmail(to)}. It expires in 10 minutes.` };
}

const verifySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code from the email"),
  next: z.string().optional(),
});

export async function verifyAdminEmailCode(_prev: FormState, form: FormData): Promise<FormState> {
  const ip = await clientIp();
  if (!rateLimit(`admin-otp-verify:${ip ?? "unknown"}`, 10, 10 * 60_000).allowed) {
    return { message: TOO_MANY };
  }
  const parsed = verifySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors as FormState["fieldErrors"] };
  }
  const who = await adminSession();
  if (!who) return { message: "Please sign in again." };

  const { data: ok, error } = await createAdminClient().rpc("mfa_email_otp_verify", {
    p_user_id: who.userId,
    p_session_id: who.sessionId,
    p_code: parsed.data.code,
  });
  if (error) return { message: dbMessage(error.message) };
  if (!ok) return { fieldErrors: { code: ["That code didn't match. Check the newest email."] } };

  // Hint for the proxy only; the database decides (public.is_admin()).
  (await cookies()).set(ADMIN_EMAIL_MFA_COOKIE, who.sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADMIN_EMAIL_MFA_MAX_AGE,
  });
  log.info("admin.otp.verified", { userId: who.userId });

  const next = safeNext(parsed.data.next, "/admin");
  redirect(next.startsWith("/admin") ? next : "/admin");
}
