// Creates or updates the root admin account from ROOT_ADMIN_* env variables.
//
//   npm run admin:root                  local (.env.local)
//   npm run admin:root -- --reset-2fa   also remove its authenticator, so the
//                                       next sign-in enrols a new one
//   node --env-file=.env.production scripts/bootstrap-admin.mjs
//
// Idempotent: an existing account gets the env password, a confirmed email and
// the ADMIN role. Admin pages still require a TOTP code (aal2): the first
// sign-in goes through /mfa/setup. The password is never printed.

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.ROOT_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ROOT_ADMIN_PASSWORD;
const name = process.env.ROOT_ADMIN_NAME?.trim() || "Root Admin";
const resetMfa = process.argv.includes("--reset-2fa");

function fail(message) {
  console.error(`admin:root: ${message}`);
  process.exit(1);
}

if (!url || !serviceKey)
  fail(
    "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) are required.",
  );
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
  fail("set ROOT_ADMIN_EMAIL to a valid email.");
if (!password) fail("set ROOT_ADMIN_PASSWORD.");
if (
  password.length < 12 ||
  !/[a-z]/.test(password) ||
  !/[A-Z]/.test(password) ||
  !/\d/.test(password)
) {
  fail("ROOT_ADMIN_PASSWORD needs 12+ characters with upper case, lower case and a digit.");
}

const db = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data: existing, error: lookupError } = await db
  .from("profiles")
  .select("id, role")
  .eq("email", email)
  .maybeSingle();
if (lookupError) fail(`lookup failed: ${lookupError.message}`);

let userId = existing?.id;
if (userId) {
  const { error } = await db.auth.admin.updateUserById(userId, { password, email_confirm: true });
  if (error) fail(`could not update ${email}: ${error.message}`);
  console.log(`Updated ${email}: password synced from env, email confirmed.`);
} else {
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name },
  });
  if (error || !data.user) fail(`could not create ${email}: ${error?.message}`);
  userId = data.user.id;
  console.log(`Created ${email}.`);
}

const { error: roleError } = await db.from("profiles").update({ role: "ADMIN" }).eq("id", userId);
if (roleError) fail(`could not grant ADMIN: ${roleError.message}`);
if (existing?.role !== "ADMIN") console.log("Granted the ADMIN role.");

if (resetMfa) {
  const { data: factors, error } = await db.auth.admin.mfa.listFactors({ userId });
  if (error) fail(`could not list authenticators: ${error.message}`);
  for (const f of factors.factors) {
    const { error: delError } = await db.auth.admin.mfa.deleteFactor({ userId, id: f.id });
    if (delError) fail(`could not remove authenticator: ${delError.message}`);
  }
  await db.from("profiles").update({ totp_enabled: false }).eq("id", userId);
  console.log(
    `Removed ${factors.factors.length} authenticator(s). The next sign-in sets up a new one.`,
  );
}

console.log("Sign in at /login, then complete two-factor setup to reach /admin.");
