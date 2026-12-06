import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/features/auth/components/form-parts";
import { ResetPasswordForm } from "@/features/auth/components/password-forms";
import { getSessionUser } from "@/features/auth/session";

export const metadata: Metadata = { title: "Recover your account" };

export default async function ResetPasswordPage() {
  // Reached through /auth/confirm, which signs the user in with the recovery token.
  const user = await getSessionUser();
  if (!user) redirect("/login?notice=link-invalid");

  return (
    <AuthCard
      eyebrow="Account recovery"
      title="Choose a new password."
      description={
        user.email ? (
          <>
            Recovering <span className="text-ink font-medium">{user.email}</span>. Once saved, you
            continue straight to your dashboard.
          </>
        ) : (
          "Once saved, you continue straight to your dashboard."
        )
      }
    >
      <ResetPasswordForm />
    </AuthCard>
  );
}
