import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, authLink, FormMessage } from "@/features/auth/components/form-parts";
import { LoginForm } from "@/features/auth/components/login-form";
import { safeNext } from "@/features/auth/schemas";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, { text: string; ok: boolean }> = {
  "check-email": { text: "Check your inbox to confirm your email, then sign in.", ok: true },
  "link-invalid": {
    text: "That link is invalid or has expired. Request a new one and try again.",
    ok: false,
  },
  "signed-out": { text: "You have been signed out.", ok: true },
  "session-ended": {
    text: "Your session is no longer valid. Please sign in again.",
    ok: false,
  },
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? safeNext(params.next) : undefined;
  const notice = typeof params.notice === "string" ? NOTICES[params.notice] : undefined;

  return (
    <AuthCard
      eyebrow="Sign in"
      title="Welcome back."
      description="Sign in to see your principal, today's accrual and every ledger entry."
      footer={
        <>
          New to Aurex?{" "}
          <Link href="/signup" className={authLink}>
            Open an account
          </Link>
        </>
      }
    >
      {notice ? (
        <div className="mb-5">
          <FormMessage message={notice.text} ok={notice.ok} />
        </div>
      ) : null}
      <LoginForm next={next} />
    </AuthCard>
  );
}
