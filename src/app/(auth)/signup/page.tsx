import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { REFERRAL_COOKIE } from "@/features/auth/constants";
import { AuthCard, authLink } from "@/features/auth/components/form-parts";
import { SignupForm } from "@/features/auth/components/signup-form";
import { referralCodeSchema } from "@/features/auth/schemas";

export const metadata: Metadata = { title: "Open an account" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const params = await searchParams;
  // The proxy stores ?ref= in a cookie; show it so the investor can see it was applied.
  const fromUrl = typeof params.ref === "string" ? params.ref : undefined;
  const fromCookie = (await cookies()).get(REFERRAL_COOKIE)?.value;
  const parsed = referralCodeSchema.safeParse(fromCookie ?? fromUrl ?? "");

  return (
    <AuthCard
      eyebrow="Step 1 of 2 · Account"
      title="Open an account."
      description="Email and password is all you need to start. Identity verification comes later, before your first withdrawal or a VIP tier."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className={authLink}>
            Sign in
          </Link>
        </>
      }
    >
      <SignupForm referralCode={parsed.success ? parsed.data : undefined} />
    </AuthCard>
  );
}
