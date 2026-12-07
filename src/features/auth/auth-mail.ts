import "server-only";

import type { User } from "@supabase/supabase-js";
import { renderEmail } from "@/features/notifications/email-templates";
import { sendEmailNow } from "@/features/notifications/outbox";
import { publicEnv } from "@/lib/env";
import { log, serializeError } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";

// Auth emails (confirm sign-up, reset password) go through our own SMTP, never
// Supabase's mailer. The admin generateLink API creates the one-time token
// (and, for sign-up, the unconfirmed user) without sending anything; we build
// the /auth/confirm link from its hashed token and send it ourselves.
// Issuing a new link invalidates the previous one for that user.

export type AuthMailResult =
  { ok: true; user: User } | { ok: false; code: string | undefined; message: string };

type Kind = "confirm_signup" | "reset_password";

function confirmPath(hashedToken: string, type: string, next: string) {
  const q = new URLSearchParams({ token_hash: hashedToken, type, next });
  return `/auth/confirm?${q.toString()}`;
}

async function deliver(kind: Kind, to: string, link: string, name?: string) {
  const { NEXT_PUBLIC_APP_URL: appUrl, NEXT_PUBLIC_APP_NAME: appName } = publicEnv();
  const mail = renderEmail(kind, { link, name }, { appUrl, appName });
  try {
    const sent = await sendEmailNow({ to, ...mail });
    if (!sent) log.error("auth.mail.smtp_missing", { kind });
  } catch (e) {
    // The account and token exist; the user can ask for a new link.
    log.error("auth.mail.send_failed", { kind, err: serializeError(e) });
  }
}

/**
 * Creates the unconfirmed account (or refreshes the token of one that is still
 * unconfirmed) and emails the confirmation link. Fails with code
 * "email_exists" when the address already belongs to a confirmed account.
 */
export async function signUpWithEmail(input: {
  email: string;
  password: string;
  data: Record<string, unknown>;
}): Promise<AuthMailResult> {
  const { data, error } = await createAdminClient().auth.admin.generateLink({
    type: "signup",
    email: input.email,
    password: input.password,
    options: { data: input.data },
  });
  if (error || !data.user) {
    return { ok: false, code: error?.code, message: error?.message ?? "no user returned" };
  }
  const p = data.properties;
  await deliver(
    "confirm_signup",
    input.email,
    confirmPath(p.hashed_token, p.verification_type, "/dashboard"),
    typeof input.data.full_name === "string" ? input.data.full_name : undefined,
  );
  return { ok: true, user: data.user };
}

/**
 * Emails a fresh confirmation link if the address belongs to an account that
 * is still unconfirmed. Without a password Supabase never creates an account
 * here, so unknown and already-confirmed addresses just do nothing.
 */
export async function resendSignupEmail(email: string) {
  // An empty password means "keep the current one" for an unconfirmed user
  // and is refused ("Signup requires a valid password") for an unknown one.
  const { data, error } = await createAdminClient().auth.admin.generateLink({
    type: "signup",
    email,
    password: "",
  });
  if (error || !data.user) return;
  const p = data.properties;
  const name = data.user.user_metadata?.full_name;
  await deliver(
    "confirm_signup",
    email,
    confirmPath(p.hashed_token, p.verification_type, "/dashboard"),
    typeof name === "string" ? name : undefined,
  );
}

/** Emails a password-reset link if the address has an account. Silent otherwise. */
export async function sendPasswordResetEmail(email: string) {
  const { data, error } = await createAdminClient().auth.admin.generateLink({
    type: "recovery",
    email,
  });
  if (error || !data.user) {
    if (error && error.code !== "user_not_found") {
      log.error("auth.mail.recovery_link_failed", { code: error.code, error: error.message });
    }
    return;
  }
  const p = data.properties;
  await deliver(
    "reset_password",
    email,
    confirmPath(p.hashed_token, p.verification_type, "/reset-password"),
  );
}
