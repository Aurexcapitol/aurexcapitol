import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of Service" };

// Placeholder. Final legal text must be supplied/approved by counsel (B10).
export default function Page() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12">
      <h1 className="text-fg-strong text-2xl font-semibold">Terms of Service</h1>
      <p className="text-muted mt-4 text-sm">
        This document is being finalised. It will set out the agreement between you and the
        operator.
      </p>
    </main>
  );
}
