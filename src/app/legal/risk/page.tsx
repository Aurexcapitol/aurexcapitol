import type { Metadata } from "next";

export const metadata: Metadata = { title: "Risk Disclosure" };

// Placeholder. Final legal text must be supplied/approved by counsel (B10).
export default function Page() {
  return (
    <main className="a-glass-strong mx-auto w-full max-w-3xl rounded-[28px] p-6 sm:p-10 md:p-12">
      <p className="a-chip">Legal</p>
      <h1 className="a-title mt-5">Risk Disclosure</h1>
      <p className="text-ink-2 mt-5 max-w-[62ch] text-base leading-relaxed">
        This document is being finalised. Crypto trading is high risk. Target returns are variable,
        can be paused or reduced, and are not guaranteed. You can lose some or all of your capital.
      </p>
    </main>
  );
}
