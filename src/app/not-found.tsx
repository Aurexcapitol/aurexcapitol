import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Page not found" };

export default async function NotFound() {
  // Rendered per request so it carries the CSP nonce like every other page.
  await connection();
  return (
    <main className="swiss bg-paper flex min-h-full flex-1 px-4 md:px-8">
      <section className="mx-auto w-full max-w-xl py-16 md:py-24">
        <p className="t-index text-ink-3">404</p>
        <h1 className="text-ink mt-4 text-4xl font-medium tracking-tight md:text-5xl">
          Page not found.
        </h1>
        <p className="text-ink-2 mt-4">That address doesn&apos;t exist, or it has moved.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/dashboard" className="l-btn l-btn--primary">
            Go to your dashboard
          </Link>
          <Link href="/" className="l-btn l-btn--secondary">
            Home
          </Link>
        </div>
      </section>
    </main>
  );
}
