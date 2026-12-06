import {
  Gauge,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  ScrollText,
  Settings,
  SlidersHorizontal,
  Users,
  Wallet,
  type LucideIcon,
  History,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown in the fixed bottom bar on phones; the rest go under "More". */
  primary: boolean;
  /** Match only the exact path (for section roots like /dashboard). */
  exact?: boolean;
};

export type ShellVariant = "investor" | "admin";

// Bottom bar order follows spec 2.1: Overview, Packages, Wallet, Referrals, More.
export const NAV: Record<ShellVariant, NavItem[]> = {
  investor: [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard, primary: true, exact: true },
    { href: "/dashboard/packages", label: "Packages", icon: Layers, primary: true },
    { href: "/dashboard/withdrawals", label: "Wallet", icon: Wallet, primary: true },
    { href: "/dashboard/referrals", label: "Referrals", icon: Users, primary: true },
    { href: "/dashboard/settings", label: "Settings & KYC", icon: Settings, primary: false },
    { href: "/dashboard/support", label: "Support", icon: LifeBuoy, primary: false },
  ],
  admin: [
    { href: "/admin", label: "Command", icon: Gauge, primary: true, exact: true },
    { href: "/admin/users", label: "Users", icon: Users, primary: true },
    { href: "/admin/packages", label: "Packages", icon: Layers, primary: true },
    { href: "/admin/ledger", label: "Ledger", icon: ScrollText, primary: true },
    { href: "/admin/settings", label: "Settings", icon: SlidersHorizontal, primary: false },
    { href: "/admin/activity", label: "Activity", icon: History, primary: false },
  ],
};

export function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
