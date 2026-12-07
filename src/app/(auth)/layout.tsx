import type { Viewport } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { BrandMark } from "@/components/brand/brand-mark";

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#090D16" },
  ],
};

const FACTS = [
  ["Accrual", "Daily at 00:00 UTC"],
  ["Payouts", "USDT · USDC"],
  ["Withdrawal SLA", "24–48 hours"],
  ["Security", "Two-factor sign-in available"],
];

/**
 * Auth screens in the Swiss grid: the form sits in columns 7–11, a quiet
 * typographic column (what the account is for) in 1–4. Phones get the form
 * alone.
 */
export default async function AuthLayout({ children }: LayoutProps<"/">) {
  // Auth pages are rendered per request: they carry the nonce-based Content
  // Security Policy (src/proxy.ts) and are never cached.
  await connection();
  return (
    <div className="swiss bg-paper text-ink flex min-h-dvh flex-col">
      <header className="border-rule border-b">
        <div className="mx-auto flex h-16 max-w-[1248px] items-center justify-between px-6">
          <Link
            href="/"
            className="text-ink flex items-center gap-2.5 text-lg font-medium tracking-[-0.02em]"
          >
            <BrandMark className="size-5 shrink-0" />
            Aurex Capitol
          </Link>
          <ThemeToggle className="l-btn l-btn--quiet px-3" />
        </div>
      </header>

      <main className="flex-1">
        <div className="mx-auto max-w-[1248px] px-6">
          <div className="grid grid-cols-4 gap-x-4 pt-10 pb-20 md:min-h-[calc(100dvh-4rem-5.5rem)] md:grid-cols-12 md:gap-x-6 md:pt-20">
            <aside className="hidden md:col-span-4 md:block">
              <p className="text-ink-3 t-index">Investor portal</p>
              <p className="mt-6 text-[2rem] leading-[1.08] font-medium tracking-[-0.03em] text-balance lg:text-[2.5rem]">
                Your capital, on a ledger you can read.
              </p>
              <dl className="mt-12 text-sm">
                {FACTS.map(([k, v]) => (
                  <div
                    key={k}
                    className="border-rule flex justify-between gap-4 border-b py-3 first:border-t"
                  >
                    <dt className="text-ink-3">{k}</dt>
                    <dd className="text-ink text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            </aside>
            <div className="col-span-4 md:col-span-6 md:col-start-7 lg:col-span-5 lg:col-start-7">
              {children}
            </div>
          </div>
        </div>
      </main>

      <footer className="border-rule border-t">
        <div className="text-ink-3 mx-auto flex max-w-[1248px] flex-col gap-2 px-6 py-6 text-xs sm:flex-row sm:justify-between">
          <p className="max-w-[70ch]">
            Variable target returns, not guaranteed. Digital asset trading carries risk; past
            performance does not guarantee future results.
          </p>
          <p className="shrink-0">support@aurexcapitol.com</p>
        </div>
      </footer>
    </div>
  );
}
