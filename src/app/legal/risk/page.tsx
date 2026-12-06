import type { Metadata } from "next";

export const metadata: Metadata = { title: "Risk Disclosure" };

// Placeholder. Final legal text must be supplied/approved by counsel (B10).
export default function Page() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12">
      <h1 className="text-fg-strong text-2xl font-semibold">Risk Disclosure</h1>
      <p className="text-muted mt-4 text-sm">
        This document is being finalised. Crypto trading is high risk. Target returns are variable,
        can be paused or reduced, and are not guaranteed. You can lose some or all of your capital.
      </p>
    </main>
  );
}
