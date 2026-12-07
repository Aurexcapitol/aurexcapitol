import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { logOut } from "@/features/auth/actions";
import { AdminEmailCodeForm } from "@/features/auth/components/email-code-form";
import { AuthCard, authLink } from "@/features/auth/components/form-parts";
import { TotpChallengeForm } from "@/features/auth/components/totp-forms";
import { maskEmail } from "@/features/auth/mask";
import { safeNext } from "@/features/auth/schemas";
import { getProfile, requireUser } from "@/features/auth/session";
import { serverEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Two-factor verification" };

/**
 * Second sign-in step. Everyone with an authenticator app enters its code.
 * Admins can instead have a code emailed to the operations inbox
 * (ADMIN_OTP_EMAIL), with or without an authenticator set up.
 */
export default async function MfaPage({ searchParams }: PageProps<"/mfa">) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : undefined);
  const user = await requireUser(next);
  if (user.aal === "aal2") redirect(next);

  const supabase = await createClient();
  const profile = await getProfile();
  const isAdmin = profile?.role === "ADMIN";
  if (isAdmin) {
    const { data: verified } = await supabase.rpc("is_admin");
    if (verified) redirect(next);
  }

  const { data } = await supabase.auth.mfa.listFactors();
  const factor = data?.totp?.find((f) => f.status === "verified");
  if (!factor && !isAdmin) redirect(`/mfa/setup?next=${encodeURIComponent(next)}`);

  const inbox = isAdmin ? maskEmail(serverEnv().ADMIN_OTP_EMAIL) : "";

  return (
    <AuthCard
      eyebrow="Security"
      title="Two-factor verification"
      description={
        factor
          ? "Enter the 6-digit code from your authenticator app."
          : "Confirm it's you with a one-time code sent by email."
      }
      footer={
        <form action={logOut}>
          <button
            type="submit"
            className="text-ink-2 hover:text-ink text-sm underline underline-offset-4"
          >
            Sign out
          </button>
        </form>
      }
    >
      <div className="flex flex-col gap-8">
        {factor ? <TotpChallengeForm factorId={factor.id} next={next} /> : null}

        {isAdmin ? (
          <section aria-labelledby="email-code-title" className="flex flex-col gap-3">
            {factor ? (
              <h2
                id="email-code-title"
                className="border-rule text-ink border-t pt-6 text-sm font-medium"
              >
                No authenticator to hand? Get a code by email
              </h2>
            ) : (
              <h2 id="email-code-title" className="sr-only">
                Email code
              </h2>
            )}
            <AdminEmailCodeForm next={next} inbox={inbox} primary={!factor} />
            {!factor ? (
              <p className="text-ink-3 text-sm">
                Prefer an app?{" "}
                <Link href={`/mfa/setup?next=${encodeURIComponent(next)}`} className={authLink}>
                  Set up an authenticator instead
                </Link>
              </p>
            ) : null}
          </section>
        ) : null}
      </div>
    </AuthCard>
  );
}
