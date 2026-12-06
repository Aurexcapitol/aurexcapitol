import type { Database } from "@/lib/supabase/database.types";

export type LedgerEvent = Database["public"]["Enums"]["ledger_event"];
export type LedgerBucket = Database["public"]["Enums"]["ledger_bucket"];

export const EVENT_LABEL: Record<LedgerEvent, string> = {
  DEPOSIT_APPROVED: "Deposit approved",
  TOPUP_APPROVED: "Top-up approved",
  UPGRADE_PROFIT_UNLOCK: "Profit unlocked on upgrade",
  DAILY_PROFIT: "Daily profit",
  REFERRAL_COMMISSION: "Referral commission",
  CYCLE_SWEEP_PROFIT: "Cycle profit unlocked",
  CYCLE_SWEEP_REFERRAL: "Referral earnings unlocked",
  WITHDRAWAL_REQUESTED: "Withdrawal requested",
  WITHDRAWAL_REJECTED_REFUND: "Withdrawal refunded",
  CAPITAL_EXIT_RELEASE: "Capital exit released",
  ADMIN_ADJUSTMENT: "Balance adjustment",
};

export const BUCKET_LABEL: Record<LedgerBucket, string> = {
  PRINCIPAL: "Principal",
  ACCRUED_PROFIT: "Cycle profit",
  WITHDRAWABLE: "Withdrawable",
  PENDING_REFERRAL: "Referral",
};
