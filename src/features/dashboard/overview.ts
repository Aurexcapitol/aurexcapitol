import "server-only";

import { getProfile } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { LedgerBucket, LedgerEvent } from "./ledger-labels";

export type TradingStatus = { paused: boolean; multiplier: number };

export type OverviewInvestment = {
  status: "ACTIVE" | "EXIT_PENDING" | "CLOSED";
  packageName: string;
  principal: number;
  accrued: number;
  withdrawable: number;
  pendingReferral: number;
  targetPct: number;
  cycleDays: number;
  exitNoticeDays: number;
  activeDays: number;
  cycleNumber: number;
  activatedAt: string;
  exitRequestedAt: string | null;
  exitUnlocksAt: string | null;
};

export type ActivityRow = {
  id: string;
  createdAt: string;
  event: LedgerEvent;
  bucket: LedgerBucket;
  credit: boolean;
  amount: number;
  balanceAfter: number | null;
};

export type PendingDeposit = {
  usd: number;
  coin: string;
  createdAt: string;
  packageName: string;
  topUp: boolean;
};

export type OverviewData = {
  firstName: string | null;
  investment: OverviewInvestment | null;
  pendingDeposit: PendingDeposit | null;
  activity: ActivityRow[];
};

const num = (v: string | number | null | undefined) =>
  v === null || v === undefined ? 0 : Number(v);

/** Global trading status for the banner (readable by every signed-in user). */
export async function getTradingStatus(): Promise<TradingStatus> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("system_settings")
    .select("profits_paused, daily_rate_multiplier")
    .limit(1)
    .maybeSingle();
  return {
    paused: data?.profits_paused ?? false,
    multiplier: num(data?.daily_rate_multiplier) || 1,
  };
}

/** Everything the overview shows, read as the investor (RLS: own rows only). */
export async function getOverview(): Promise<OverviewData> {
  const supabase = await createClient();
  const profile = await getProfile();

  const [inv, dep, ledger] = await Promise.all([
    supabase
      .from("investments")
      .select(
        "status, principal_usd, accrued_cycle_profit_usd, withdrawable_balance_usd, pending_referral_usd, locked_target_return_pct, locked_cycle_days, locked_exit_notice_days, active_days_completed, current_cycle_number, activated_at, exit_requested_at, exit_unlocks_at, packages(name)",
      )
      .maybeSingle(),
    supabase
      .from("deposits")
      .select("claimed_usd_amount, coin_symbol, created_at, deposit_type, packages(name)")
      .eq("status", "PENDING")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("ledger_transactions")
      .select("id, created_at, event_type, bucket, direction, amount_usd, balance_after_usd")
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const i = inv.data;
  const d = dep.data;

  return {
    firstName: profile?.full_name?.trim().split(/\s+/)[0] ?? null,
    investment: i
      ? {
          status: i.status,
          packageName: i.packages?.name ?? "Your tier",
          principal: num(i.principal_usd),
          accrued: num(i.accrued_cycle_profit_usd),
          withdrawable: num(i.withdrawable_balance_usd),
          pendingReferral: num(i.pending_referral_usd),
          targetPct: num(i.locked_target_return_pct),
          cycleDays: i.locked_cycle_days,
          exitNoticeDays: i.locked_exit_notice_days,
          activeDays: i.active_days_completed,
          cycleNumber: i.current_cycle_number,
          activatedAt: i.activated_at,
          exitRequestedAt: i.exit_requested_at,
          exitUnlocksAt: i.exit_unlocks_at,
        }
      : null,
    pendingDeposit: d
      ? {
          usd: num(d.claimed_usd_amount),
          coin: d.coin_symbol,
          createdAt: d.created_at,
          packageName: d.packages?.name ?? "your tier",
          topUp: d.deposit_type === "UPGRADE_TOPUP",
        }
      : null,
    activity: (ledger.data ?? []).map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      event: r.event_type,
      bucket: r.bucket,
      credit: r.direction === "CREDIT",
      amount: num(r.amount_usd),
      balanceAfter: r.balance_after_usd === null ? null : num(r.balance_after_usd),
    })),
  };
}
