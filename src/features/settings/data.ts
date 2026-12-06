import "server-only";

import { redirect } from "next/navigation";
import { getProfile } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { IdType } from "./schemas";

const num = (v: string | number | null | undefined) =>
  v === null || v === undefined ? 0 : Number(v);

export type KycStatus = "NOT_SUBMITTED" | "PENDING" | "APPROVED" | "REJECTED";

export type KycSubmission = {
  legalName: string;
  country: string;
  idType: IdType;
  submittedAt: string;
  reviewedAt: string | null;
};

export type PayoutRail = { coin: "USDT" | "USDC"; network: string; fee: number };

export type SettingsData = {
  fullName: string;
  email: string;
  memberSince: string;
  referralCode: string;
  kyc: {
    status: KycStatus;
    rejectionReason: string | null;
    latest: KycSubmission | null;
  };
  wallet: {
    coin: string;
    network: string;
    address: string;
    /** Withdrawals are blocked until this time (24 h after a change). */
    unlockedAt: string | null;
    /** False when the admin has since disabled this network. */
    railActive: boolean;
  } | null;
  rails: PayoutRail[];
  /** A payout in progress locks the wallet (spec 3.5). */
  payoutPending: boolean;
  totpEnabled: boolean;
  isAdmin: boolean;
  now: number;
};

export async function getSettingsData(): Promise<SettingsData> {
  const supabase = await createClient();
  const profile = await getProfile();
  if (!profile) redirect("/auth/session-ended");

  const [prof, kyc, rails, pending, factors] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "created_at, kyc_rejection_reason, payout_coin, payout_network, payout_wallet_address, wallet_unlocked_at",
      )
      .eq("id", profile.id)
      .single(),
    supabase
      .from("kyc_submissions")
      .select("legal_full_name, country, id_type, submitted_at, reviewed_at")
      .order("submitted_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("payout_networks")
      .select("coin_symbol, network, flat_fee_usd")
      .eq("is_active", true)
      .order("coin_symbol")
      .order("network"),
    supabase.from("withdrawals").select("id").eq("status", "PENDING").limit(1),
    supabase.auth.mfa.listFactors(),
  ]);

  const p = prof.data;
  const k = kyc.data;
  const railList: PayoutRail[] = (rails.data ?? []).map((r) => ({
    coin: r.coin_symbol as "USDT" | "USDC",
    network: r.network,
    fee: num(r.flat_fee_usd),
  }));

  return {
    fullName: profile.full_name ?? "",
    email: profile.email,
    memberSince: p?.created_at ?? new Date().toISOString(),
    referralCode: profile.referral_code,
    kyc: {
      status: profile.kyc_status,
      rejectionReason: p?.kyc_rejection_reason ?? null,
      latest: k
        ? {
            legalName: k.legal_full_name,
            country: k.country,
            idType: k.id_type,
            submittedAt: k.submitted_at,
            reviewedAt: k.reviewed_at,
          }
        : null,
    },
    wallet:
      p?.payout_wallet_address && p.payout_coin && p.payout_network
        ? {
            coin: p.payout_coin,
            network: p.payout_network,
            address: p.payout_wallet_address,
            unlockedAt: p.wallet_unlocked_at,
            railActive: railList.some(
              (r) => r.coin === p.payout_coin && r.network === p.payout_network,
            ),
          }
        : null,
    rails: railList,
    payoutPending: (pending.data ?? []).length > 0,
    totpEnabled: (factors.data?.totp ?? []).some((f) => f.status === "verified"),
    isAdmin: profile.role === "ADMIN",
    now: Date.now(),
  };
}
