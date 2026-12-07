import type { Viewport } from "next";
import { redirect } from "next/navigation";
import { InstallButton } from "@/components/pwa/install-button";
import { AppShell } from "@/components/shell/app-shell";
import { SignOutButton } from "@/components/shell/sign-out-button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { ToastProvider } from "@/components/ui/toast";
import { getProfile, requireUser } from "@/features/auth/session";
import { getTradingStatus } from "@/features/dashboard/overview";
import { StatusBanner } from "@/features/dashboard/status-banner";
import { NotificationBell } from "@/features/notifications/bell";
import { getBellData } from "@/features/notifications/data";
import { ChatFab } from "@/features/support/chat-fab";
import { getSupportContacts } from "@/features/support/contacts";

// The portal shares the landing page's light/dark themes.
export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#090D16" },
  ],
};

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const user = await requireUser("/dashboard");
  const [profile, status, bell, contacts] = await Promise.all([
    getProfile(),
    getTradingStatus(),
    getBellData(),
    getSupportContacts(),
  ]);
  // A verified token whose account is gone (deleted user, local db reset).
  if (!profile) redirect("/auth/session-ended");
  // Staff accounts are not investors: they work from the console.
  if (profile.role === "ADMIN") redirect("/admin");

  return (
    <ToastProvider>
      <AppShell
        variant="investor"
        banner={<StatusBanner status={status} />}
        topBarEnd={
          <>
            <span className="text-ink-2 hidden max-w-56 truncate pr-2 text-sm lg:block">
              {profile?.full_name || profile?.email}
            </span>
            <InstallButton />
            <ThemeToggle className="l-btn l-btn--quiet px-3" />
            <NotificationBell userId={user.id} initial={bell.items} initialUnread={bell.unread} />
            <SignOutButton />
          </>
        }
      >
        {children}
      </AppShell>
      <ChatFab contacts={contacts} placement="portal" />
    </ToastProvider>
  );
}
