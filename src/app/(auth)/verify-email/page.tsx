import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, authLink } from "@/features/auth/components/form-parts";
import { ResendConfirmationForm } from "@/features/auth/components/password-forms";
import { forgotPasswordSchema } from "@/features/auth/schemas";

export const metadata: Metadata = { title: "Confirm your email" };

export default async function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  const params = await searchParams;
  const parsed = forgotPasswordSchema.safeParse({ email: params.email });
  const email = parsed.success ? parsed.data.email : undefined;

  return (
    <AuthCard
      eyebrow="Step 2 of 2 · Confirm email"
      title="Check your inbox."
      description={
        email ? (
          <>
            We sent a confirmation link to <span className="text-ink font-medium">{email}</span>.
            Open it on this device to activate your account.
          </>
        ) : (
          "We sent you a confirmation link. Open it on this device to activate your account."
        )
      }
      footer={
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
          <span>
            Wrong address?{" "}
            <Link href="/signup" className={authLink}>
              Start again
            </Link>
          </span>
          <span>
            Already confirmed?{" "}
            <Link href="/login" className={authLink}>
              Sign in
            </Link>
          </span>
        </div>
      }
    >
      <ol className="mb-6 text-sm">
        {[
          "Open the email from Aurex Capitol.",
          "Select “Confirm email”. The link works once and expires after 24 hours.",
          "You land in your dashboard, signed in.",
        ].map((step, i) => (
          <li key={step} className="flex items-start gap-3 py-2">
            <span className="a-display flex size-7 shrink-0 items-center justify-center rounded-full bg-(image:--a-grad-soft) text-xs font-bold text-(--a-accent)">
              {i + 1}
            </span>
            <span className="text-ink pt-1">{step}</span>
          </li>
        ))}
      </ol>
      <p className="text-ink-3 mb-4 text-xs">Nothing after a few minutes? Check spam, then:</p>
      <ResendConfirmationForm email={email} />
    </AuthCard>
  );
}
