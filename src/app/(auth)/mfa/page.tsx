import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { logOut } from "@/features/auth/actions";
import { AuthCard } from "@/features/auth/components/form-parts";
import { TotpChallengeForm } from "@/features/auth/components/totp-forms";
import { safeNext } from "@/features/auth/schemas";
import { requireUser } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Two-factor verification" };

export default async function MfaPage({ searchParams }: PageProps<"/mfa">) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : undefined);
  const user = await requireUser(next);
  if (user.aal === "aal2") redirect(next);

  const supabase = await createClient();
  const { data } = await supabase.auth.mfa.listFactors();
  const factor = data?.totp?.[0];
  if (!factor) redirect(`/mfa/setup?next=${encodeURIComponent(next)}`);

  return (
    <AuthCard
      eyebrow="Security"
      title="Two-factor verification"
      description="Enter the 6-digit code from your authenticator app."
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
      <TotpChallengeForm factorId={factor.id} next={next} />
    </AuthCard>
  );
}
