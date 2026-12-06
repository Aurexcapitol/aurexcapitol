import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/features/auth/components/form-parts";
import { TotpEnrollForm } from "@/features/auth/components/totp-forms";
import { safeNext } from "@/features/auth/schemas";
import { getProfile, requireUser } from "@/features/auth/session";

export const metadata: Metadata = { title: "Set up two-factor authentication" };

export default async function MfaSetupPage({ searchParams }: PageProps<"/mfa/setup">) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : undefined);
  const user = await requireUser(next);
  if (user.aal === "aal2") redirect(next);
  const profile = await getProfile();

  return (
    <AuthCard
      eyebrow="Security"
      title="Set up two-factor authentication"
      description={
        profile?.role === "ADMIN"
          ? "Two-factor authentication is required for admin accounts."
          : "Protect withdrawals and account changes with a code from your phone."
      }
    >
      <TotpEnrollForm next={next} />
    </AuthCard>
  );
}
