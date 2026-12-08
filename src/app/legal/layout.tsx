import Link from "next/link";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Logo } from "@/features/landing/site-nav";

const DOCS = [
  ["/legal/terms", "Terms"],
  ["/legal/privacy", "Privacy"],
  ["/legal/risk", "Risk disclosure"],
] as const;

// Legal pages are prerendered (see isPrerenderedPage in src/lib/security.ts).
export default function LegalLayout({ children }: LayoutProps<"/legal">) {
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

      <div className="flex-1 px-4 pt-12 pb-20 md:px-6 md:pt-16">
        <nav aria-label="Legal documents" className="mx-auto mb-6 flex max-w-3xl flex-wrap gap-2">
          {DOCS.map(([href, label]) => (
            <Link key={href} href={href} className="a-btn a-btn--ghost min-h-9 px-4 text-sm">
              {label}
            </Link>
          ))}
        </nav>
        {children}
      </div>

      <footer className="px-4 pb-6 md:px-6">
        <p className="text-ink-3 mx-auto max-w-[1200px] border-t border-(--a-hairline) pt-6 text-xs">
          Variable target returns, not guaranteed. Digital asset trading carries risk; past
          performance does not guarantee future results.
        </p>
      </footer>
    </div>
  );
}
