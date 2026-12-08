import type { Viewport } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Logo } from "@/features/landing/site-nav";

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8F7F5" },
    { media: "(prefers-color-scheme: dark)", color: "#0A0913" },
  ],
};

const FACTS = [
  ["Accrual", "Daily at 00:00 UTC"],
  ["Payouts", "USDT · USDC"],
  ["Withdrawal SLA", "24–48 hours"],
  ["Security", "Two-factor sign-in available"],
];

/**
 * Auth screens in the Aurora language: a glass form card on the right, a
 * short statement of what the account is for on the left. Phones get the
 * form alone.
 */
export default async function AuthLayout({ children }: LayoutProps<"/">) {
  // Auth pages are rendered per request: they carry the nonce-based Content
  // Security Policy (src/proxy.ts) and are never cached.
  await connection();
  return (
    <div className="aurora text-ink flex min-h-dvh flex-col overflow-x-clip">
      <div className="a-ambient" aria-hidden>
        <span />
        <span />
        <span />
        <span />
      </div>

      <header className="px-4 pt-4 md:px-6">
        <div className="a-glass-strong mx-auto flex h-16 max-w-[1200px] items-center justify-between rounded-full pr-2 pl-3 md:pl-4">
          <Link href="/" className="flex items-center" aria-label="Aurex Capitol, home">
            <Logo className="flex items-center gap-2.5" />
          </Link>
          <ThemeToggle className="l-btn l-btn--quiet px-3" />
        </div>
      </header>

      <main className="flex-1">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-12 px-4 pt-10 pb-20 md:min-h-[calc(100dvh-5rem-5.5rem)] md:grid-cols-12 md:gap-6 md:px-6 md:pt-12">
          <aside className="hidden md:col-span-5 md:block lg:col-span-5">
            <p className="a-chip">Investor portal</p>
            <p className="a-display mt-6 text-[2.25rem] leading-[1.08] font-bold tracking-[-0.03em] text-balance lg:text-[2.75rem]">
              Your capital, on a ledger <span className="a-grad-text">you can read.</span>
            </p>
            <dl className="mt-10 grid grid-cols-2 gap-3 text-sm">
              {FACTS.map(([k, v]) => (
                <div key={k} className="a-glass rounded-[20px] px-4 py-3.5">
                  <dt className="text-ink-3 text-xs">{k}</dt>
                  <dd className="text-ink mt-1 font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </aside>
          <div className="md:col-span-7 lg:col-span-6 lg:col-start-7">
            <div className="a-glass-strong mx-auto w-full max-w-[34rem] rounded-[28px] p-6 shadow-(--a-shadow-lg) sm:p-8 md:p-10">
              {children}
            </div>
          </div>
        </div>
      </main>

      <footer className="px-4 pb-6 md:px-6">
        <div className="text-ink-3 mx-auto flex max-w-[1200px] flex-col gap-2 border-t border-(--a-hairline) pt-6 text-xs sm:flex-row sm:justify-between">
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
