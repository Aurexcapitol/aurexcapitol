import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Page not found" };

export default async function NotFound() {
  // Rendered per request so it carries the CSP nonce like every other page.
  await connection();
  return (
    <main className="aurora text-ink flex min-h-dvh flex-1 items-center px-4 md:px-8">
      <div className="a-ambient" aria-hidden>
        <span />
        <span />
        <span />
        <span />
      </div>
      <section className="a-glass-strong mx-auto w-full max-w-xl rounded-[28px] p-8 md:p-12">
        <p className="a-display a-grad-text text-6xl font-bold tracking-tight md:text-7xl">404</p>
        <h1 className="a-title mt-4">Page not found.</h1>
        <p className="text-ink-2 mt-4">That address doesn&apos;t exist, or it has moved.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/dashboard" className="a-btn a-btn--primary">
            Go to your dashboard
          </Link>
          <Link href="/" className="a-btn a-btn--ghost">
            Home
          </Link>
        </div>
      </section>
    </main>
  );
}
