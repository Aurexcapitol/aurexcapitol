import "server-only";

import { getProfile } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";
import { dbErrorCode, friendlyDbError } from "./errors";

export type Tier = {
  id: string;
  name: string;
  badge: string | null;
  description: string | null;
  minDeposit: number;
  maxDeposit: number | null;
  cycleDays: number;
  targetPct: number;
  exitNoticeDays: number;
  coins: string[];
  isVip: boolean;
  vipChat: boolean;
  perks: string[];
  visibility: "PUBLIC" | "SOLD_OUT" | "HIDDEN_INVITE";
};

export type Holding = {
  packageId: string;
  status: "ACTIVE" | "EXIT_PENDING" | "CLOSED";
  principal: number;
};

export type DepositRow = {
  id: string;
  createdAt: string;
  tierName: string;
  topUp: boolean;
  coin: string;
  network: string;
  coinAmount: number;
  usd: number;
  confirmedUsd: number | null;
  txid: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejectionReason: string | null;
};

export type InvestorContext = {
  kycStatus: "NOT_SUBMITTED" | "PENDING" | "APPROVED" | "REJECTED";
  holding: Holding | null;
  pending: DepositRow | null;
};

const num = (v: string | number | null | undefined) =>
  v === null || v === undefined ? 0 : Number(v);

const TIER_COLUMNS =
  "id, name, badge, description, min_deposit, max_deposit, cycle_days, target_return_pct, exit_notice_days, allowed_coins, is_vip, vip_chat_enabled, perks, visibility";

type TierRow = {
  id: string;
  name: string;
  badge: string | null;
  description: string | null;
  min_deposit: number | string;
  max_deposit: number | string | null;
  cycle_days: number;
  target_return_pct: number | string;
  exit_notice_days: number;
  allowed_coins: string[];
  is_vip: boolean;
  vip_chat_enabled: boolean;
  perks: unknown;
  visibility: Tier["visibility"];
};

function toTier(r: TierRow): Tier {
  return {
    id: r.id,
    name: r.name,
    badge: r.badge,
    description: r.description,
    minDeposit: num(r.min_deposit),
    maxDeposit: r.max_deposit === null ? null : num(r.max_deposit),
    cycleDays: r.cycle_days,
    targetPct: num(r.target_return_pct),
    exitNoticeDays: r.exit_notice_days,
    coins: r.allowed_coins,
    isVip: r.is_vip,
    vipChat: r.vip_chat_enabled,
    perks: Array.isArray(r.perks) ? r.perks.filter((p): p is string => typeof p === "string") : [],
    visibility: r.visibility,
  };
}

/** Tiers this investor may see (RLS: public, sold out, and granted invite-only). */
export async function getTiers(): Promise<Tier[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("packages")
    .select(TIER_COLUMNS)
    .order("sort_order")
    .order("min_deposit");
  return (data ?? []).map((r) => toTier(r as TierRow));
}

export async function getTier(id: string): Promise<Tier | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("packages").select(TIER_COLUMNS).eq("id", id).maybeSingle();
  return data ? toTier(data as TierRow) : null;
}

export async function getDeposits(limit = 20): Promise<DepositRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("deposits")
    .select(
      "id, created_at, deposit_type, coin_symbol, network, claimed_coin_amount, claimed_usd_amount, confirmed_usd_amount, txid, status, rejection_reason, packages(name)",
    )
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []).map((d) => ({
    id: d.id,
    createdAt: d.created_at,
    tierName: d.packages?.name ?? "Tier",
    topUp: d.deposit_type === "UPGRADE_TOPUP",
    coin: d.coin_symbol,
    network: d.network,
    coinAmount: num(d.claimed_coin_amount),
    usd: num(d.claimed_usd_amount),
    confirmedUsd: d.confirmed_usd_amount === null ? null : num(d.confirmed_usd_amount),
    txid: d.txid,
    status: d.status,
    rejectionReason: d.rejection_reason,
  }));
}

export async function getInvestorContext(deposits?: DepositRow[]): Promise<InvestorContext> {
  const supabase = await createClient();
  const [profile, inv, deps] = await Promise.all([
    getProfile(),
    supabase.from("investments").select("package_id, status, principal_usd").maybeSingle(),
    deposits ? Promise.resolve(deposits) : getDeposits(5),
  ]);
  return {
    kycStatus: profile?.kyc_status ?? "NOT_SUBMITTED",
    holding: inv.data
      ? {
          packageId: inv.data.package_id,
          status: inv.data.status,
          principal: num(inv.data.principal_usd),
        }
      : null,
    pending: deps.find((d) => d.status === "PENDING") ?? null,
  };
}

export type Wallet = {
  id: string;
  coin: "USDT" | "USDC" | "BTC" | "ETH";
  network: string;
  address: string;
  instructions: string | null;
};

export type Reveal =
  | { state: "revealed"; acceptanceId: string; acceptedAt: string; wallets: Wallet[] }
  | { state: "needs-terms" }
  | { state: "blocked"; message: string; code: string | null };

/** Wallets for a tier if a valid risk-terms acceptance exists (never records one). */
export async function getReveal(packageId: string): Promise<Reveal> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reveal_deposit_wallets", {
    p_package_id: packageId,
    p_accept: false,
  });
  if (error) {
    const code = dbErrorCode(error.message);
    if (code === "AX428") return { state: "needs-terms" };
    return {
      state: "blocked",
      code,
      message: friendlyDbError(error.message, "This tier can't be funded right now."),
    };
  }
  const d = data as {
    acceptance_id: string;
    accepted_at: string;
    wallets: Wallet[];
  };
  return {
    state: "revealed",
    acceptanceId: d.acceptance_id,
    acceptedAt: d.accepted_at,
    wallets: d.wallets,
  };
}

/** What this investor can do with a tier, for the tier list buttons. */
export type TierAction =
  | { kind: "start" | "topup" | "upgrade"; label: string }
  | { kind: "kyc"; label: string }
  | { kind: "disabled"; label: string };

export function tierAction(tier: Tier, ctx: InvestorContext): TierAction {
  if (tier.visibility === "SOLD_OUT") return { kind: "disabled", label: "Pool full · Waitlist" };
  if (ctx.holding?.status === "EXIT_PENDING")
    return { kind: "disabled", label: "Paused during capital exit" };
  if (tier.isVip && ctx.kycStatus !== "APPROVED")
    return { kind: "kyc", label: "Verify identity to unlock" };

  const active = ctx.holding?.status === "ACTIVE" ? ctx.holding : null;
  if (!active) return { kind: "start", label: "Start investment" };
  if (active.packageId === tier.id) return { kind: "topup", label: "Top up" };
  if (tier.maxDeposit !== null && active.principal >= tier.maxDeposit)
    return { kind: "disabled", label: "Below your principal" };
  return { kind: "upgrade", label: `Upgrade to ${tier.name}` };
}

/** USD range this deposit may fall in so the new total fits the tier. */
export function depositRange(tier: Tier, ctx: InvestorContext) {
  const principal = ctx.holding?.status === "ACTIVE" ? ctx.holding.principal : 0;
  const min = Math.max(tier.minDeposit - principal, 0.01);
  const max = tier.maxDeposit === null ? null : Math.max(tier.maxDeposit - principal, 0);
  return { principal, min, max };
}
