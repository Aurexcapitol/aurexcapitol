import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

// Admin reads go through the admin's own session: RLS lets an ADMIN with an
// aal2 session read every row (public.is_admin()). The service-role client is
// used only to sign 15-minute links to private files (spec 3.13), after the
// page has already passed requireAdmin().

const SIGNED_URL_SECONDS = 15 * 60;
const num = (v: string | number | null | undefined) =>
  v === null || v === undefined ? 0 : Number(v);

export type RunRow = Database["public"]["Tables"]["daily_profit_runs"]["Row"];

export type Overview = {
  /** Server time of this read, for "waiting 26 h" labels. */
  now: number;
  activePrincipal: number;
  activeInvestors: number;
  withdrawableTotal: number;
  pendingPayoutsTotal: number;
  pendingReferralTotal: number;
  cycleUnlocks7d: { count: number; usd: number };
  exitUnlocks7d: { count: number; usd: number };
  today: string;
  todayRun: RunRow | null;
  lastRun: RunRow | null;
  profitsPaused: boolean;
  multiplier: number;
  settingsUpdatedAt: string;
  settingsUpdatedBy: string | null;
  queues: Record<QueueTab, number> & { exitsNoticed: number };
};

export const QUEUE_TABS = ["deposits", "withdrawals", "exits", "kyc", "tickets"] as const;
export type QueueTab = (typeof QUEUE_TABS)[number];

export async function getOverview(): Promise<Overview> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_overview");
  if (error || !data) throw new Error(`admin_overview failed: ${error?.message ?? "no data"}`);
  const o = data as Record<string, unknown>;
  const q = o.queues as Record<string, number>;
  const pair = (v: unknown) => {
    const p = v as { count: number; usd: number | string };
    return { count: Number(p.count), usd: num(p.usd) };
  };
  return {
    now: Date.now(),
    activePrincipal: num(o.active_principal as string),
    activeInvestors: Number(o.active_investors),
    withdrawableTotal: num(o.withdrawable_total as string),
    pendingPayoutsTotal: num(o.pending_payouts_total as string),
    pendingReferralTotal: num(o.pending_referral_total as string),
    cycleUnlocks7d: pair(o.cycle_unlocks_7d),
    exitUnlocks7d: pair(o.exit_unlocks_7d),
    today: String(o.today),
    todayRun: (o.today_run as RunRow | null) ?? null,
    lastRun: (o.last_run as RunRow | null) ?? null,
    profitsPaused: Boolean(o.profits_paused),
    multiplier: num(o.multiplier as string),
    settingsUpdatedAt: String(o.settings_updated_at),
    settingsUpdatedBy: (o.settings_updated_by as string | null) ?? null,
    queues: {
      deposits: q.deposits,
      withdrawals: q.withdrawals,
      exits: q.exits,
      kyc: q.kyc,
      tickets: q.tickets,
      exitsNoticed: q.exits_noticed,
    },
  };
}

async function signMany(bucket: string, paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return out;
  const { data } = await createAdminClient()
    .storage.from(bucket)
    .createSignedUrls(unique, SIGNED_URL_SECONDS);
  for (const s of data ?? []) if (s.path && s.signedUrl) out.set(s.path, s.signedUrl);
  return out;
}

type Who = { name: string; email: string };
const who = (p: { full_name: string | null; email: string } | null): Who => ({
  name: p?.full_name || p?.email || "Unknown investor",
  email: p?.email ?? "",
});

// ---- deposits -----------------------------------------------------------------

export type DepositItem = {
  id: string;
  createdAt: string;
  investor: Who & { userId: string; kyc: string };
  type: "INITIAL" | "UPGRADE_TOPUP";
  packageName: string;
  packageMin: number;
  packageMax: number | null;
  coin: string;
  network: string;
  coinAmount: number;
  claimedUsd: number;
  rate: number;
  rateSource: string;
  txid: string;
  proofUrl: string | null;
  proofIsPdf: boolean;
  current: { packageName: string; principal: number; accrued: number; status: string } | null;
};

export async function getDepositQueue(): Promise<DepositItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("deposits")
    .select(
      "id, created_at, user_id, deposit_type, coin_symbol, network, claimed_coin_amount, claimed_usd_amount, locked_usd_rate, rate_source, txid, proof_storage_path, packages(name, min_deposit, max_deposit), profiles!deposits_user_id_fkey(full_name, email, kyc_status)",
    )
    .eq("status", "PENDING")
    .order("created_at", { ascending: true })
    .limit(50);
  const rows = data ?? [];

  const userIds = rows.map((d) => d.user_id);
  const [signed, invs] = await Promise.all([
    signMany(
      "deposit-proofs",
      rows.map((d) => d.proof_storage_path ?? ""),
    ),
    userIds.length
      ? supabase
          .from("investments")
          .select("user_id, status, principal_usd, accrued_cycle_profit_usd, packages(name)")
          .in("user_id", userIds)
      : Promise.resolve({ data: [] as never[] }),
  ]);
  const invByUser = new Map((invs.data ?? []).map((i) => [i.user_id, i]));

  return rows.map((d) => {
    const inv = invByUser.get(d.user_id);
    return {
      id: d.id,
      createdAt: d.created_at,
      investor: {
        ...who(d.profiles),
        userId: d.user_id,
        kyc: d.profiles?.kyc_status ?? "NOT_SUBMITTED",
      },
      type: d.deposit_type,
      packageName: d.packages?.name ?? "—",
      packageMin: num(d.packages?.min_deposit),
      packageMax: d.packages?.max_deposit == null ? null : num(d.packages.max_deposit),
      coin: d.coin_symbol,
      network: d.network,
      coinAmount: num(d.claimed_coin_amount),
      claimedUsd: num(d.claimed_usd_amount),
      rate: num(d.locked_usd_rate),
      rateSource: d.rate_source,
      txid: d.txid,
      proofUrl: d.proof_storage_path ? (signed.get(d.proof_storage_path) ?? null) : null,
      proofIsPdf: (d.proof_storage_path ?? "").toLowerCase().endsWith(".pdf"),
      current: inv
        ? {
            packageName: inv.packages?.name ?? "—",
            principal: num(inv.principal_usd),
            accrued: num(inv.accrued_cycle_profit_usd),
            status: inv.status,
          }
        : null,
    };
  });
}

// ---- payouts --------------------------------------------------------------------

export type PayoutItem = {
  id: string;
  requestedAt: string;
  investor: Who & { userId: string };
  type: "CYCLE_PROFIT" | "CAPITAL_EXIT";
  gross: number;
  fee: number;
  net: number;
  coin: string;
  network: string;
  wallet: string;
};

export async function getPayoutQueue(type: "CYCLE_PROFIT" | "CAPITAL_EXIT"): Promise<PayoutItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("withdrawals")
    .select(
      "id, requested_at, user_id, withdrawal_type, gross_usd_amount, network_fee_usd, net_usd_amount, payout_coin, payout_network, destination_wallet, profiles!withdrawals_user_id_fkey(full_name, email)",
    )
    .eq("status", "PENDING")
    .eq("withdrawal_type", type)
    .order("requested_at", { ascending: true })
    .limit(50);
  return (data ?? []).map((w) => ({
    id: w.id,
    requestedAt: w.requested_at,
    investor: { ...who(w.profiles), userId: w.user_id },
    type: w.withdrawal_type,
    gross: num(w.gross_usd_amount),
    fee: num(w.network_fee_usd),
    net: num(w.net_usd_amount),
    coin: w.payout_coin,
    network: w.payout_network,
    wallet: w.destination_wallet,
  }));
}

export type ExitNotice = {
  userId: string;
  investor: Who;
  packageName: string;
  principal: number;
  accrued: number;
  requestedAt: string;
  unlocksAt: string;
};

/** Exits still in their notice period; they become payouts when they mature. */
export async function getExitNotices(): Promise<ExitNotice[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("investments")
    .select(
      "user_id, principal_usd, accrued_cycle_profit_usd, exit_requested_at, exit_unlocks_at, packages(name), profiles!investments_user_id_fkey(full_name, email)",
    )
    .eq("status", "EXIT_PENDING")
    .order("exit_unlocks_at", { ascending: true })
    .limit(50);
  return (data ?? []).map((i) => ({
    userId: i.user_id,
    investor: who(i.profiles),
    packageName: i.packages?.name ?? "—",
    principal: num(i.principal_usd),
    accrued: num(i.accrued_cycle_profit_usd),
    requestedAt: i.exit_requested_at ?? "",
    unlocksAt: i.exit_unlocks_at ?? "",
  }));
}

// ---- KYC ------------------------------------------------------------------------

export type KycDoc = { label: string; url: string | null; isPdf: boolean };
export type KycItem = {
  id: string;
  submittedAt: string;
  investor: Who & { userId: string; joinedAt: string; profileName: string | null };
  legalName: string;
  dob: string;
  country: string;
  idType: string;
  docs: KycDoc[];
};

export async function getKycQueue(): Promise<KycItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("kyc_submissions")
    .select(
      "id, submitted_at, user_id, legal_full_name, dob, country, id_type, front_doc_path, back_doc_path, selfie_doc_path, profiles!kyc_submissions_user_id_fkey(full_name, email, created_at)",
    )
    .eq("status", "PENDING")
    .order("submitted_at", { ascending: true })
    .limit(30);
  const rows = data ?? [];
  const signed = await signMany(
    "kyc-docs",
    rows.flatMap((k) => [k.front_doc_path, k.back_doc_path ?? "", k.selfie_doc_path]),
  );
  const doc = (label: string, path: string | null): KycDoc | null =>
    path
      ? { label, url: signed.get(path) ?? null, isPdf: path.toLowerCase().endsWith(".pdf") }
      : null;

  return rows.map((k) => ({
    id: k.id,
    submittedAt: k.submitted_at,
    investor: {
      ...who(k.profiles),
      userId: k.user_id,
      joinedAt: k.profiles?.created_at ?? "",
      profileName: k.profiles?.full_name ?? null,
    },
    legalName: k.legal_full_name,
    dob: k.dob,
    country: k.country,
    idType: k.id_type,
    docs: [
      doc("ID front", k.front_doc_path),
      doc("ID back", k.back_doc_path),
      doc("Selfie with ID", k.selfie_doc_path),
    ].filter((d): d is KycDoc => d !== null),
  }));
}

// ---- tickets ----------------------------------------------------------------------

export type TicketRow = {
  id: string;
  subject: string;
  category: Database["public"]["Enums"]["ticket_category"];
  status: Database["public"]["Enums"]["ticket_status"];
  lastMessageAt: string;
  investor: Who;
};

export async function getTicketQueue(): Promise<TicketRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("tickets")
    .select(
      "id, subject, category, status, last_message_at, profiles!tickets_user_id_fkey(full_name, email)",
    )
    .in("status", ["OPEN", "IN_PROGRESS"])
    // Waiting on us first, then oldest first.
    .order("status", { ascending: true })
    .order("last_message_at", { ascending: true })
    .limit(50);
  return (data ?? []).map((t) => ({
    id: t.id,
    subject: t.subject,
    category: t.category,
    status: t.status,
    lastMessageAt: t.last_message_at,
    investor: who(t.profiles),
  }));
}

/** Latest daily runs, newest first, for the run history on the overview. */
export async function getRecentRuns(limit = 10): Promise<RunRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("daily_profit_runs")
    .select("*")
    .order("run_date", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`daily_profit_runs failed: ${error.message}`);
  return data ?? [];
}
