import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, authLink } from "@/features/auth/components/form-parts";
import { ForgotPasswordForm } from "@/features/auth/components/password-forms";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      eyebrow="Account recovery"
      title="Forgot your password?"
      description="Enter the email you signed up with. We'll send a one-time link to recover your account and choose a new password."
      footer={
        <div className="flex flex-col gap-2">
          <span>
            Remembered it?{" "}
            <Link href="/login" className={authLink}>
              Back to sign in
            </Link>
          </span>
          <span className="text-ink-3 text-xs">
            Lost access to your email or authenticator app? Write to support@aurexcapitol.com from
            your registered address.
          </span>
        </div>
      }
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
