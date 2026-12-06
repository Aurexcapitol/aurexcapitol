import "server-only";

import { redirect } from "next/navigation";
import { getProfile } from "@/features/auth/session";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

const num = (v: string | number | null | undefined) =>
  v === null || v === undefined ? 0 : Number(v);

/** Sums USD amounts in cents so floating-point drift never shows. */
const sumUsd = (values: number[]) => values.reduce((s, v) => s + Math.round(v * 100), 0) / 100;

export type RefereeStatus = "ACTIVE" | "EXIT_PENDING" | "CLOSED" | "NONE";

export type Referee = {
  key: string;
  name: string;
  joinedAt: string;
  status: RefereeStatus;
  earned: number;
};

export type EarningRow = {
  id: string;
  createdAt: string;
  kind: "COMMISSION" | "UNLOCKED" | "ADJUSTMENT";
  credit: boolean;
  amount: number;
  balanceAfter: number | null;
  refereeName: string | null;
};

/** Why the investor is or is not earning commission today (spec 3.9). */
export type Eligibility = "EARNING" | "MARKET_PAUSED" | "EXIT_PENDING" | "NO_INVESTMENT";

export type ReferralData = {
  code: string;
  link: string;
  commissionPct: number;
  eligibility: Eligibility;
  pending: number;
  unlockedToDate: number;
  lifetime: number;
  /** Present while the investor's own cycle is running, for the unlock estimate. */
  cycle: { cycleDays: number; activeDays: number } | null;
  referees: Referee[];
  earnings: EarningRow[];
};

const STATUSES = new Set<RefereeStatus>(["ACTIVE", "EXIT_PENDING", "CLOSED", "NONE"]);

export async function getReferralData(): Promise<ReferralData> {
  const supabase = await createClient();
  const [profile, inv, settings, refs, log, swept] = await Promise.all([
    getProfile(),
    supabase
      .from("investments")
      .select("status, pending_referral_usd, locked_cycle_days, active_days_completed")
      .maybeSingle(),
    supabase
      .from("system_settings")
      .select("referral_commission_pct, profits_paused")
      .limit(1)
      .maybeSingle(),
    supabase.rpc("my_referrals"),
    supabase.rpc("my_referral_earnings", { max_rows: 30 }),
    supabase
      .from("ledger_transactions")
      .select("amount_usd")
      .eq("bucket", "PENDING_REFERRAL")
      .eq("event_type", "CYCLE_SWEEP_REFERRAL")
      .eq("direction", "DEBIT"),
  ]);

  // Layout and page render in parallel, so guard here too (see dashboard layout).
  if (!profile) redirect("/auth/session-ended");

  const i = inv.data;
  const paused = settings.data?.profits_paused ?? false;
  const eligibility: Eligibility =
    !i || i.status === "CLOSED"
      ? "NO_INVESTMENT"
      : i.status === "EXIT_PENDING"
        ? "EXIT_PENDING"
        : paused
          ? "MARKET_PAUSED"
          : "EARNING";

  const referees: Referee[] = (refs.data ?? []).map((r) => ({
    key: r.ref_key,
    name: r.display_name,
    joinedAt: r.joined_at,
    status: STATUSES.has(r.investment_status as RefereeStatus)
      ? (r.investment_status as RefereeStatus)
      : "NONE",
    earned: num(r.earned_usd),
  }));

  const link = new URL("/", publicEnv().NEXT_PUBLIC_APP_URL);
  link.searchParams.set("ref", profile.referral_code);

  return {
    code: profile.referral_code,
    link: link.toString(),
    commissionPct: num(settings.data?.referral_commission_pct),
    eligibility,
    pending: num(i?.pending_referral_usd),
    unlockedToDate: sumUsd((swept.data ?? []).map((r) => num(r.amount_usd))),
    lifetime: sumUsd(referees.map((r) => r.earned)),
    cycle:
      i && i.status === "ACTIVE"
        ? { cycleDays: i.locked_cycle_days, activeDays: i.active_days_completed }
        : null,
    referees,
    earnings: (log.data ?? []).map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      kind:
        r.event_type === "REFERRAL_COMMISSION"
          ? "COMMISSION"
          : r.event_type === "CYCLE_SWEEP_REFERRAL"
            ? "UNLOCKED"
            : "ADJUSTMENT",
      credit: r.direction === "CREDIT",
      amount: num(r.amount_usd),
      balanceAfter: r.balance_after_usd === null ? null : num(r.balance_after_usd),
      refereeName: r.referee_name ?? null,
    })),
  };
}
