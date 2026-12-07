import "server-only";

import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { maskEmail } from "@/features/auth/mask";
import { formatUsd } from "@/lib/utils";

// Staff-only activity: the admin_actions audit trail (every console change,
// written by the admin_* database functions) and the admin_alerts feed (events
// the system raised for operators, also relayed to Telegram).

export const ACTIVITY_PAGE_SIZE = 50;

export const ACTION_GROUPS = {
  money: [
    "DEPOSIT_APPROVED",
    "DEPOSIT_REJECTED",
    "WITHDRAWAL_PAID",
    "WITHDRAWAL_REJECTED",
    "BALANCE_ADJUSTED",
  ],
  investors: [
    "KYC_APPROVED",
    "KYC_REJECTED",
    "PACKAGE_ACCESS_GRANTED",
    "PACKAGE_ACCESS_REVOKED",
    "TICKET_STATUS",
  ],
  engine: ["PROFITS_PAUSED", "PROFITS_RESUMED", "MULTIPLIER_CHANGED", "PROFIT_RUN_MANUAL"],
  config: [
    "PACKAGE_CREATED",
    "PACKAGE_UPDATED",
    "PACKAGE_DELETED",
    "SETTINGS_UPDATED",
    "PAYOUT_NETWORK_CREATED",
    "PAYOUT_NETWORK_UPDATED",
    "DEPOSIT_WALLET_CREATED",
    "DEPOSIT_WALLET_UPDATED",
    "FEED_PAYOUT_SHOWN",
    "FEED_PAYOUT_HIDDEN",
    "TESTIMONIAL_CREATED",
    "TESTIMONIAL_UPDATED",
    "TESTIMONIAL_DELETED",
  ],
} as const;
export type ActionGroup = keyof typeof ACTION_GROUPS;
export const GROUP_LABEL: Record<ActionGroup, string> = {
  money: "Money",
  investors: "Investors",
  engine: "Daily engine",
  config: "Configuration",
};

const ACTION_LABEL: Record<string, string> = {
  DEPOSIT_APPROVED: "Approved deposit",
  DEPOSIT_REJECTED: "Rejected deposit",
  WITHDRAWAL_PAID: "Marked payout paid",
  WITHDRAWAL_REJECTED: "Rejected payout",
  BALANCE_ADJUSTED: "Adjusted balance",
  KYC_APPROVED: "Verified identity",
  KYC_REJECTED: "Rejected identity documents",
  PACKAGE_ACCESS_GRANTED: "Granted tier access",
  PACKAGE_ACCESS_REVOKED: "Removed tier access",
  TICKET_STATUS: "Changed ticket status",
  PROFITS_PAUSED: "Paused daily profits",
  PROFITS_RESUMED: "Resumed daily profits",
  MULTIPLIER_CHANGED: "Changed multiplier",
  PROFIT_RUN_MANUAL: "Ran the daily batch",
  ADMIN_SIGNIN_EMAIL_CODE: "Signed in with an email code",
  PACKAGE_CREATED: "Created tier",
  PACKAGE_UPDATED: "Edited tier",
  PACKAGE_DELETED: "Deleted tier",
  SETTINGS_UPDATED: "Changed settings",
  PAYOUT_NETWORK_CREATED: "Added payout network",
  PAYOUT_NETWORK_UPDATED: "Edited payout network",
  DEPOSIT_WALLET_CREATED: "Added deposit wallet",
  DEPOSIT_WALLET_UPDATED: "Edited deposit wallet",
  FEED_PAYOUT_SHOWN: "Showed payout on homepage",
  FEED_PAYOUT_HIDDEN: "Hid payout from homepage",
  TESTIMONIAL_CREATED: "Added testimonial",
  TESTIMONIAL_UPDATED: "Edited testimonial",
  TESTIMONIAL_DELETED: "Deleted testimonial",
};

export function actionLabel(action: string) {
  return (
    ACTION_LABEL[action] ?? action.charAt(0) + action.slice(1).toLowerCase().replace(/_/g, " ")
  );
}

const FIELD_LABEL: Record<string, string> = {
  referral_commission_pct: "referral %",
  min_withdrawal_usd: "minimum withdrawal",
  homepage_feed_enabled: "homepage feed",
  target_return_pct: "target %",
  cycle_days: "cycle days",
  exit_notice_days: "exit notice",
  min_deposit: "minimum",
  max_deposit: "maximum",
  flat_fee_usd: "fee",
  is_active: "active",
  is_published: "published",
  vip_chat_enabled: "VIP chat",
  allowed_coins: "coins",
};

const show = (v: Json | undefined): string => {
  if (v === null || v === undefined) return "none";
  if (typeof v === "boolean") return v ? "on" : "off";
  if (Array.isArray(v)) return v.map((x) => show(x)).join(", ");
  if (typeof v === "object") return "…";
  return String(v);
};

function changes(diff: Record<string, Json> | undefined) {
  if (!diff) return "";
  const parts = Object.entries(diff)
    .filter(([, v]) => Array.isArray(v) && v.length === 2)
    .slice(0, 3)
    .map(([k, v]) => {
      const [a, b] = v as Json[];
      return `${FIELD_LABEL[k] ?? k.replace(/_/g, " ")} ${show(a)} → ${show(b)}`;
    });
  const more = Object.keys(diff).length - parts.length;
  return parts.join("; ") + (more > 0 ? ` (+${more} more)` : "");
}

/** One-line, plain-English summary of an audit entry. */
export function summarize(action: string, raw: Json): string {
  const d = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<
    string,
    Json
  >;
  const usd = (v: Json | undefined) => formatUsd(Number(v ?? 0));
  switch (action) {
    case "DEPOSIT_APPROVED":
      return `${d.type === "UPGRADE_TOPUP" ? "Top-up" : "Deposit"} of ${usd(d.confirmed_usd)} into ${show(d.package)}${
        Number(d.confirmed_usd) !== Number(d.claimed_usd) ? ` (claimed ${usd(d.claimed_usd)})` : ""
      }`;
    case "DEPOSIT_REJECTED":
      return `${usd(d.claimed_usd)}: ${show(d.reason)}`;
    case "WITHDRAWAL_PAID":
      return `${usd(d.net_usd)} ${d.type === "CAPITAL_EXIT" ? "capital exit" : "profit payout"} · tx ${String(d.txid ?? "").slice(0, 10)}…`;
    case "WITHDRAWAL_REJECTED":
      return `${usd(d.gross_usd)} refunded to withdrawable: ${show(d.reason)}`;
    case "BALANCE_ADJUSTED":
      return `${d.direction === "CREDIT" ? "+" : "−"}${usd(d.amount)} ${String(d.bucket ?? "")
        .toLowerCase()
        .replace(/_/g, " ")} → ${usd(d.balance_after)}: ${show(d.reason)}`;
    case "KYC_REJECTED":
      return show(d.reason);
    case "PACKAGE_ACCESS_GRANTED":
    case "PACKAGE_ACCESS_REVOKED":
      return show(d.package);
    case "TICKET_STATUS":
      return `${show(d.from)} → ${show(d.to)}`.toLowerCase().replace(/_/g, " ");
    case "MULTIPLIER_CHANGED":
      return `${Number(d.from).toFixed(2)}x → ${Number(d.to).toFixed(2)}x`;
    case "PROFIT_RUN_MANUAL":
      return `${show(d.run_date)}: ${String(d.status ?? "")
        .toLowerCase()
        .replace(/_/g, " ")}${
        d.users_credited !== undefined ? `, ${show(d.users_credited)} credited` : ""
      }`;
    case "PACKAGE_UPDATED":
      return `${show(d.name)}: ${changes(d.changes as Record<string, Json>)}`;
    case "PACKAGE_CREATED":
    case "PACKAGE_DELETED":
      return `${show(d.name)} · ${show(d.target_return_pct)}% per ${show(d.cycle_days)} days`;
    case "SETTINGS_UPDATED":
      return changes(d as Record<string, Json>);
    case "PAYOUT_NETWORK_UPDATED":
    case "DEPOSIT_WALLET_UPDATED":
      return `${show(d.network ?? d.wallet)}: ${changes(d.changes as Record<string, Json>)}`;
    case "PAYOUT_NETWORK_CREATED":
      return `${show(d.coin_symbol)} ${show(d.network)}, fee ${usd(d.flat_fee_usd)}`;
    case "DEPOSIT_WALLET_CREATED":
      return `${show(d.coin_symbol)} ${show(d.network)}`;
    case "TESTIMONIAL_CREATED":
    case "TESTIMONIAL_DELETED":
      return `From ${show(d.author_display_name)}`;
    case "TESTIMONIAL_UPDATED":
      return changes(d as Record<string, Json>);
    case "ADMIN_SIGNIN_EMAIL_CODE":
      return `Code sent to ${maskEmail(String(d.sent_to ?? ""))}`;
    default:
      return "";
  }
}

export type ActivityEntry = {
  id: string;
  createdAt: string;
  adminId: string | null;
  admin: string;
  action: string;
  label: string;
  summary: string;
  href: string | null;
  investor: string | null;
};

export type ActivityFilters = { admin: string; group: ActionGroup | ""; page: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseActivityFilters(
  sp: Record<string, string | string[] | undefined>,
): ActivityFilters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const group = one("group");
  return {
    admin: UUID.test(one("admin")) ? one("admin") : "",
    group: group in ACTION_GROUPS ? (group as ActionGroup) : "",
    page: Math.max(1, Number.parseInt(one("page") || "1", 10) || 1),
  };
}

export async function listActivity(f: ActivityFilters) {
  const supabase = await createClient();
  let q = supabase
    .from("admin_actions")
    .select(
      "id, created_at, admin_id, action, target_table, target_id, details, admin:profiles!admin_actions_admin_id_fkey(full_name, email)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false });
  if (f.admin) q = q.eq("admin_id", f.admin);
  if (f.group) q = q.in("action", [...ACTION_GROUPS[f.group]]);
  const offset = (f.page - 1) * ACTIVITY_PAGE_SIZE;
  const { data, count, error } = await q.range(offset, offset + ACTIVITY_PAGE_SIZE - 1);
  if (error) throw new Error(`admin_actions failed: ${error.message}`);
  const rows = data ?? [];

  // Resolve the investor behind each entry so it can link to their page.
  const idsFor = (table: string) =>
    rows
      .filter((r) => r.target_table === table && r.target_id && UUID.test(r.target_id))
      .map((r) => r.target_id!);
  const [deps, wds, invs] = await Promise.all([
    idsFor("deposits").length
      ? supabase.from("deposits").select("id, user_id").in("id", idsFor("deposits"))
      : Promise.resolve({ data: [] as { id: string; user_id: string }[] }),
    idsFor("withdrawals").length
      ? supabase.from("withdrawals").select("id, user_id").in("id", idsFor("withdrawals"))
      : Promise.resolve({ data: [] as { id: string; user_id: string }[] }),
    idsFor("investments").length
      ? supabase.from("investments").select("id, user_id").in("id", idsFor("investments"))
      : Promise.resolve({ data: [] as { id: string; user_id: string }[] }),
  ]);
  const owner = new Map<string, string>();
  for (const r of [...(deps.data ?? []), ...(wds.data ?? []), ...(invs.data ?? [])])
    owner.set(r.id, r.user_id);

  const userIds = new Set<string>();
  const userOf = (r: (typeof rows)[number]) => {
    const d = (r.details ?? {}) as Record<string, Json>;
    if (r.target_table === "user_package_access") return r.target_id;
    if (typeof d.user_id === "string") return d.user_id;
    return r.target_id ? (owner.get(r.target_id) ?? null) : null;
  };
  for (const r of rows) {
    const u = userOf(r);
    if (u) userIds.add(u);
  }
  const names = new Map<string, string>();
  if (userIds.size) {
    const { data: ps } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", [...userIds]);
    for (const p of ps ?? []) names.set(p.id, p.full_name || p.email);
  }

  const hrefFor = (r: (typeof rows)[number], user: string | null) => {
    if (user) return `/admin/users/${user}`;
    switch (r.target_table) {
      case "packages":
        return r.action === "PACKAGE_DELETED"
          ? "/admin/packages"
          : `/admin/packages/${r.target_id}`;
      case "tickets":
        return `/admin/support/${r.target_id}`;
      case "daily_profit_runs":
        return "/admin";
      case "system_settings":
        return r.action.startsWith("PROFITS_") || r.action === "MULTIPLIER_CHANGED"
          ? "/admin"
          : "/admin/settings";
      case "payout_networks":
      case "deposit_wallets":
      case "testimonials":
      case "withdrawals":
        return "/admin/settings";
      default:
        return null;
    }
  };

  const entries: ActivityEntry[] = rows.map((r) => {
    const user = userOf(r);
    return {
      id: r.id,
      createdAt: r.created_at,
      adminId: r.admin_id,
      admin: r.admin ? r.admin.full_name || r.admin.email : "System",
      action: r.action,
      label: actionLabel(r.action),
      summary: summarize(r.action, r.details),
      href: hrefFor(r, user),
      investor: user ? (names.get(user) ?? null) : null,
    };
  });
  return { entries, total: count ?? 0 };
}

export async function listAdmins() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, email, totp_enabled, created_at")
    .eq("role", "ADMIN")
    .order("created_at");
  return (data ?? []).map((p) => ({
    id: p.id,
    name: p.full_name || p.email,
    email: p.email,
    totp: p.totp_enabled,
  }));
}

// ---- system alerts ------------------------------------------------------------------------

const ALERT_LABEL: Record<string, string> = {
  NEW_DEPOSIT: "Deposit submitted",
  NEW_WITHDRAWAL: "Payout requested",
  EXIT_PAYOUT_DUE: "Capital exit payout due",
  CAPITAL_EXIT_REQUESTED: "Capital exit requested",
  CAPITAL_EXIT_CANCELLED: "Capital exit cancelled",
  KYC_SUBMITTED: "Identity documents uploaded",
  NEW_TICKET: "Support request",
  TICKET_MESSAGE: "Investor replied",
  CRON_FAILED: "Daily run failed",
  CRON_SKIPPED: "Daily run skipped",
  EXIT_BLOCKED_NO_WALLET: "Exit held: no payout wallet",
  APP_ERROR: "Application error",
};

export type AlertEntry = {
  id: string;
  createdAt: string;
  kind: string;
  label: string;
  who: string | null;
  detail: string;
  delivery: "sent" | "pending" | "failed";
  critical: boolean;
};

export async function listAlerts(page: number) {
  const supabase = await createClient();
  const offset = (page - 1) * ACTIVITY_PAGE_SIZE;
  const { data, count, error } = await supabase
    .from("admin_alerts")
    .select("id, created_at, kind, payload, status", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + ACTIVITY_PAGE_SIZE - 1);
  if (error) throw new Error(`admin_alerts failed: ${error.message}`);
  const entries: AlertEntry[] = (data ?? []).map((a) => {
    const p = (a.payload ?? {}) as Record<string, Json>;
    const bits = [
      p.usd !== undefined ? formatUsd(Number(p.usd)) : null,
      p.principal !== undefined ? `${formatUsd(Number(p.principal))} principal` : null,
      typeof p.subject === "string" ? p.subject : null,
      typeof p.run_date === "string" ? `run ${p.run_date}` : null,
      typeof p.error === "string" ? p.error : null,
      typeof p.coin === "string" ? `${p.coin} ${show(p.network)}` : null,
      typeof p.path === "string" ? `${show(p.method)} ${p.path}` : null,
    ].filter(Boolean);
    return {
      id: a.id,
      createdAt: a.created_at,
      kind: a.kind,
      label: ALERT_LABEL[a.kind] ?? actionLabel(a.kind),
      who:
        typeof p.user_name === "string" && p.user_name
          ? p.user_name
          : typeof p.user_email === "string"
            ? p.user_email
            : null,
      detail: bits.join(" · "),
      delivery: a.status === "SENT" ? "sent" : a.status === "FAILED" ? "failed" : "pending",
      critical: ["CRON_FAILED", "EXIT_BLOCKED_NO_WALLET", "APP_ERROR"].includes(a.kind),
    };
  });
  return { entries, total: count ?? 0 };
}

export async function getQueueCounts() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_queue_counts");
  const c = (data ?? {}) as Record<string, number>;
  const review = (c.deposits ?? 0) + (c.withdrawals ?? 0) + (c.kyc ?? 0) + (c.tickets ?? 0);
  return { review, failedRuns: c.failed_runs ?? 0 };
}
