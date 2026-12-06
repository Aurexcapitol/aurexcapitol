import "server-only";

import { createClient } from "@/lib/supabase/server";

const num = (v: string | number | null | undefined) =>
  v === null || v === undefined ? 0 : Number(v);

export type WalletInvestment = {
  status: "ACTIVE" | "EXIT_PENDING" | "CLOSED";
  packageName: string;
  principal: number;
  accrued: number;
  withdrawable: number;
  exitNoticeDays: number;
  exitRequestedAt: string | null;
  exitUnlocksAt: string | null;
};

export type PayoutWallet = {
  coin: string;
  network: string;
  address: string;
  unlockedAt: string | null;
  /** null when this network is not currently enabled for payouts */
  fee: number | null;
};

export type WithdrawalRow = {
  id: string;
  requestedAt: string;
  type: "CYCLE_PROFIT" | "CAPITAL_EXIT";
  gross: number;
  fee: number;
  net: number;
  coin: string;
  network: string;
  destination: string;
  status: "PENDING" | "PAID" | "REJECTED";
  txid: string | null;
  explorerUrl: string | null;
  paidAt: string | null;
  rejectionReason: string | null;
};

export type WalletData = {
  investment: WalletInvestment | null;
  kycStatus: "NOT_SUBMITTED" | "PENDING" | "APPROVED" | "REJECTED";
  wallet: PayoutWallet | null;
  minWithdrawal: number;
  hasPendingDeposit: boolean;
  withdrawals: WithdrawalRow[];
  /** When this snapshot was read (ms), so countdowns use one clock. */
  now: number;
};

function explorer(template: string | null | undefined, txid: string | null) {
  if (!template || !txid) return null;
  const url = template.replace("{txid}", encodeURIComponent(txid));
  return url.startsWith("https://") ? url : null;
}

export async function getWalletData(userId: string): Promise<WalletData> {
  const supabase = await createClient();
  const [inv, prof, settings, nets, wds, dep] = await Promise.all([
    supabase
      .from("investments")
      .select(
        "status, principal_usd, accrued_cycle_profit_usd, withdrawable_balance_usd, locked_exit_notice_days, exit_requested_at, exit_unlocks_at, packages(name)",
      )
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("kyc_status, payout_coin, payout_network, payout_wallet_address, wallet_unlocked_at")
      .eq("id", userId)
      .single(),
    supabase.from("system_settings").select("min_withdrawal_usd").maybeSingle(),
    supabase.from("payout_networks").select("coin_symbol, network, flat_fee_usd, explorer_tx_url"),
    supabase
      .from("withdrawals")
      .select(
        "id, requested_at, withdrawal_type, gross_usd_amount, network_fee_usd, net_usd_amount, payout_coin, payout_network, destination_wallet, status, outgoing_txid, paid_at, rejection_reason",
      )
      .order("requested_at", { ascending: false })
      .limit(25),
    supabase.from("deposits").select("id").eq("status", "PENDING").limit(1),
  ]);

  const networks = nets.data ?? [];
  const findNet = (coin: string | null, network: string | null) =>
    networks.find((n) => n.coin_symbol === coin && n.network === network);

  const i = inv.data;
  const p = prof.data;
  const payoutNet = p ? findNet(p.payout_coin, p.payout_network) : undefined;

  return {
    investment: i
      ? {
          status: i.status,
          packageName: i.packages?.name ?? "Your tier",
          principal: num(i.principal_usd),
          accrued: num(i.accrued_cycle_profit_usd),
          withdrawable: num(i.withdrawable_balance_usd),
          exitNoticeDays: i.locked_exit_notice_days,
          exitRequestedAt: i.exit_requested_at,
          exitUnlocksAt: i.exit_unlocks_at,
        }
      : null,
    kycStatus: p?.kyc_status ?? "NOT_SUBMITTED",
    wallet:
      p?.payout_wallet_address && p.payout_coin && p.payout_network
        ? {
            coin: p.payout_coin,
            network: p.payout_network,
            address: p.payout_wallet_address,
            unlockedAt: p.wallet_unlocked_at,
            fee: payoutNet ? num(payoutNet.flat_fee_usd) : null,
          }
        : null,
    minWithdrawal: num(settings.data?.min_withdrawal_usd) || 20,
    hasPendingDeposit: (dep.data ?? []).length > 0,
    now: Date.now(),
    withdrawals: (wds.data ?? []).map((w) => ({
      id: w.id,
      requestedAt: w.requested_at,
      type: w.withdrawal_type,
      gross: num(w.gross_usd_amount),
      fee: num(w.network_fee_usd),
      net: num(w.net_usd_amount),
      coin: w.payout_coin,
      network: w.payout_network,
      destination: w.destination_wallet,
      status: w.status,
      txid: w.outgoing_txid,
      explorerUrl: explorer(
        findNet(w.payout_coin, w.payout_network)?.explorer_tx_url,
        w.outgoing_txid,
      ),
      paidAt: w.paid_at,
      rejectionReason: w.rejection_reason,
    })),
  };
}

export type Check = { label: string; ok: boolean; detail: string; href?: string; cta?: string };

const utc = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/** The eligibility checklist shown beside the withdrawal form (spec 3.5). */
export function withdrawalChecks(d: WalletData, now = new Date()): Check[] {
  const pending = d.withdrawals.find((w) => w.status === "PENDING");
  const cooling = !!d.wallet?.unlockedAt && new Date(d.wallet.unlockedAt) > now;
  const withdrawable = d.investment?.withdrawable ?? 0;
  return [
    {
      label: "Identity verified",
      ok: d.kycStatus === "APPROVED",
      detail:
        d.kycStatus === "PENDING"
          ? "Your documents are being reviewed."
          : d.kycStatus === "REJECTED"
            ? "Verification was rejected. Resubmit in Settings."
            : d.kycStatus === "APPROVED"
              ? "Approved."
              : "Needed once, before your first withdrawal.",
      href:
        d.kycStatus === "APPROVED" || d.kycStatus === "PENDING"
          ? undefined
          : "/dashboard/settings#kyc",
      cta: "Verify",
    },
    {
      label: "Payout wallet set",
      ok: !!d.wallet,
      detail: d.wallet
        ? `${d.wallet.coin} on ${d.wallet.network}`
        : "A USDT or USDC address you control.",
      href: d.wallet ? undefined : "/dashboard/settings#wallet",
      cta: "Add wallet",
    },
    {
      label: "Wallet security hold cleared",
      ok: !!d.wallet && !cooling,
      detail: cooling
        ? `Wallet changed recently. Unlocks ${utc.format(new Date(d.wallet!.unlockedAt!))} UTC.`
        : "Withdrawals pause for 24 h after a wallet change.",
    },
    {
      label: `At least $${d.minWithdrawal.toFixed(0)} withdrawable`,
      ok: withdrawable >= d.minWithdrawal,
      detail: "Profit unlocks to withdrawable at the end of each cycle.",
    },
    {
      label: "No payout in progress",
      ok: !pending,
      detail: pending ? "One withdrawal at a time, paid within 24–48 h." : "Clear.",
    },
  ];
}
