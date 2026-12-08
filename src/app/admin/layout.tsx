import type { Viewport } from "next";
import Link from "next/link";
import { AppShell } from "@/components/shell/app-shell";
import { SignOutButton } from "@/components/shell/sign-out-button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { ToastProvider } from "@/components/ui/toast";
import { getQueueCounts } from "@/features/admin/activity-data";
import { requireAdmin } from "@/features/auth/session";
import { cn } from "@/lib/utils";

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8F7F5" },
    { media: "(prefers-color-scheme: dark)", color: "#0A0913" },
  ],
};

// ADMIN role + TOTP-verified (aal2) session, checked on every request.
// The database enforces the same rule through public.is_admin().
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const { profile } = await requireAdmin("/admin");
  const counts = await getQueueCounts();

  return (
    <ToastProvider>
      <AppShell
        variant="admin"
        banner={
          counts.failedRuns ? (
            <div
              role="alert"
              className="bg-critical-wash rounded-2xl border border-[color-mix(in_srgb,var(--l-critical)_35%,transparent)] px-4 py-2.5 text-sm backdrop-blur-xl md:px-5"
            >
              <span className="text-critical font-medium">
                {counts.failedRuns === 1
                  ? "A daily profit run failed."
                  : `${counts.failedRuns} daily profit runs failed.`}
              </span>{" "}
              <Link href="/admin" className="text-ink underline decoration-1 underline-offset-4">
                Retry it from the Command page
              </Link>
              <span className="text-ink-2">; later dates wait until it succeeds.</span>
            </div>
          ) : undefined
        }
        topBarEnd={
          <>
            <Link
              href="/admin"
              className={cn(
                "mr-1 flex min-h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium",
                counts.review
                  ? "bg-(image:--a-grad) text-white shadow-[0_4px_14px_rgb(124_58_237/0.3)]"
                  : "text-ink-3 border border-(--a-hairline)",
              )}
            >
              <span className="tabular-nums">{counts.review}</span>
              {/* Same words for everyone; only visually hidden on small screens. */}
              <span className="max-sm:sr-only">{counts.review ? "to review" : "All clear"}</span>
            </Link>
            <span className="text-ink-2 hidden max-w-56 truncate px-2 text-sm lg:block">
              {profile.full_name || profile.email}
            </span>
            <ThemeToggle className="l-btn l-btn--quiet px-3" />
            <SignOutButton />
          </>
        }
      >
        {children}
      </AppShell>
    </ToastProvider>
  );
}
