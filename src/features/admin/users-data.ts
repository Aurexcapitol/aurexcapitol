import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

type Enums = Database["public"]["Enums"];
const num = (v: string | number | null | undefined) =>
  v === null || v === undefined ? 0 : Number(v);

export const USER_FILTERS = [
  "ALL",
  "INVESTING",
  "NO_INVESTMENT",
  "KYC_PENDING",
  "FLAGGED",
  "ADMINS",
] as const;
export type UserFilter = (typeof USER_FILTERS)[number];
export const PAGE_SIZE = 50;

export type DirectoryRow = {
  id: string;
  email: string;
  name: string | null;
  role: Enums["app_role"];
  kyc: Enums["kyc_status"];
  joinedAt: string;
  investment: Enums["investment_status"] | null;
  packageName: string | null;
  principal: number;
  withdrawable: number;
  referrerEmail: string | null;
  referrals: number;
  flags: string[];
};

export async function listUsers(opts: {
  q: string;
  filter: UserFilter;
  page: number;
}): Promise<{ rows: DirectoryRow[]; total: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_users", {
    p_query: opts.q || undefined,
    p_filter: opts.filter,
    p_limit: PAGE_SIZE,
    p_offset: (opts.page - 1) * PAGE_SIZE,
  });
  if (error) throw new Error(`admin_list_users failed: ${error.message}`);
  const rows = data ?? [];
  return {
    total: rows.length ? Number(rows[0].total_count) : 0,
    rows: rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.full_name,
      role: r.role,
      kyc: r.kyc_status,
      joinedAt: r.created_at,
      investment: r.investment_status,
      packageName: r.package_name,
      principal: num(r.principal_usd),
      withdrawable: num(r.withdrawable_usd),
      referrerEmail: r.referrer_email,
      referrals: Number(r.referral_count),
      flags: r.flags ?? [],
    })),
  };
}

// ---- detail -------------------------------------------------------------------------

export type UserFlag = {
  flag: string;
  relation: string;
  otherId: string;
  otherEmail: string;
};

export type KycSubmission = {
  id: string;
  status: Enums["review_status"];
  legalName: string;
  dob: string;
  country: string;
  idType: string;
  submittedAt: string;
  rejectionReason: string | null;
  docs: { label: string; url: string | null; isPdf: boolean }[];
};

export type UserDetail = {
  now: number;
  profile: {
    id: string;
    email: string;
    name: string | null;
    role: Enums["app_role"];
    kyc: Enums["kyc_status"];
    kycReason: string | null;
    referralCode: string;
    joinedAt: string;
    registrationIp: string | null;
    totp: boolean;
    wallet: { coin: string; network: string; address: string } | null;
    walletUnlockedAt: string | null;
  };
  referrer: { id: string; email: string; name: string | null } | null;
  investment: {
    status: Enums["investment_status"];
    packageName: string;
    principal: number;
    accrued: number;
    withdrawable: number;
    pendingReferral: number;
    targetPct: number;
    cycleDays: number;
    activeDays: number;
    cycleNumber: number;
    noticeDays: number;
    activatedAt: string;
    exitUnlocksAt: string | null;
  } | null;
  deposits: {
    id: string;
    createdAt: string;
    type: Enums["deposit_type"];
    status: Enums["review_status"];
    packageName: string;
    coin: string;
    network: string;
    claimed: number;
    confirmed: number | null;
    txid: string;
    reason: string | null;
  }[];
  withdrawals: {
    id: string;
    requestedAt: string;
    type: Enums["withdrawal_type"];
    status: Enums["withdrawal_status"];
    gross: number;
    net: number;
    coin: string;
    network: string;
    txid: string | null;
    reason: string | null;
  }[];
  ledger: {
    id: string;
    createdAt: string;
    bucket: Enums["ledger_bucket"];
    direction: Enums["ledger_direction"];
    amount: number;
    balanceAfter: number | null;
    event: Enums["ledger_event"];
    note: string | null;
    by: string | null;
  }[];
  kyc: KycSubmission[];
  referrals: { id: string; email: string; name: string | null; joinedAt: string }[];
  flags: UserFlag[];
  hiddenTiers: { id: string; name: string; granted: boolean }[];
};

export async function getUserDetail(userId: string): Promise<UserDetail | null> {
  const supabase = await createClient();
  const { data: p } = await supabase
    .from("profiles")
    .select(
      "id, email, full_name, role, kyc_status, kyc_rejection_reason, referral_code, created_at, registration_ip, totp_enabled, payout_coin, payout_network, payout_wallet_address, wallet_unlocked_at, referred_by",
    )
    .eq("id", userId)
    .maybeSingle();
  if (!p) return null;

  const [referrer, inv, deps, wds, ledger, kyc, refs, flags, hidden, access] = await Promise.all([
    p.referred_by
      ? supabase
          .from("profiles")
          .select("id, email, full_name")
          .eq("id", p.referred_by)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("investments")
      .select(
        "status, principal_usd, accrued_cycle_profit_usd, withdrawable_balance_usd, pending_referral_usd, locked_target_return_pct, locked_cycle_days, active_days_completed, current_cycle_number, locked_exit_notice_days, activated_at, exit_unlocks_at, packages(name)",
      )
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("deposits")
      .select(
        "id, created_at, deposit_type, status, coin_symbol, network, claimed_usd_amount, confirmed_usd_amount, txid, rejection_reason, packages(name)",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("withdrawals")
      .select(
        "id, requested_at, withdrawal_type, status, gross_usd_amount, net_usd_amount, payout_coin, payout_network, outgoing_txid, rejection_reason",
      )
      .eq("user_id", userId)
      .order("requested_at", { ascending: false })
      .limit(25),
    supabase
      .from("ledger_transactions")
      .select(
        "id, created_at, bucket, direction, amount_usd, balance_after_usd, event_type, note, created_by",
      )
      .eq("user_id", userId)
      .order("seq", { ascending: false })
      .limit(60),
    supabase
      .from("kyc_submissions")
      .select(
        "id, status, legal_full_name, dob, country, id_type, submitted_at, rejection_reason, front_doc_path, back_doc_path, selfie_doc_path",
      )
      .eq("user_id", userId)
      .order("submitted_at", { ascending: false })
      .limit(5),
    supabase
      .from("profiles")
      .select("id, email, full_name, created_at")
      .eq("referred_by", userId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.rpc("admin_user_flags", { p_user_ids: [userId] }),
    supabase
      .from("packages")
      .select("id, name")
      .eq("visibility", "HIDDEN_INVITE")
      .order("sort_order"),
    supabase.from("user_package_access").select("package_id").eq("user_id", userId),
  ]);

  // Names for admin-authored ledger rows.
  const authorIds = [
    ...new Set((ledger.data ?? []).map((l) => l.created_by).filter((x): x is string => !!x)),
  ];
  const authors = new Map<string, string>();
  if (authorIds.length) {
    const { data } = await supabase
      .from("profiles")
      .select("id, email, full_name")
      .in("id", authorIds);
    for (const a of data ?? []) authors.set(a.id, a.full_name || a.email);
  }

  // Only the latest submission's files are signed (15 minutes, spec 3.13).
  const latest = kyc.data?.[0];
  const signed = new Map<string, string>();
  const latestPaths = latest
    ? [latest.front_doc_path, latest.back_doc_path, latest.selfie_doc_path].filter(
        (x): x is string => !!x,
      )
    : [];
  if (latestPaths.length) {
    const { data } = await createAdminClient()
      .storage.from("kyc-docs")
      .createSignedUrls(latestPaths, 15 * 60);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }
  const doc = (label: string, path: string | null) =>
    path
      ? [{ label, url: signed.get(path) ?? null, isPdf: path.toLowerCase().endsWith(".pdf") }]
      : [];

  const granted = new Set((access.data ?? []).map((a) => a.package_id));
  const i = inv.data;

  return {
    now: Date.now(),
    profile: {
      id: p.id,
      email: p.email,
      name: p.full_name,
      role: p.role,
      kyc: p.kyc_status,
      kycReason: p.kyc_rejection_reason,
      referralCode: p.referral_code,
      joinedAt: p.created_at,
      registrationIp: (p.registration_ip as string | null) ?? null,
      totp: p.totp_enabled,
      wallet:
        p.payout_wallet_address && p.payout_coin && p.payout_network
          ? { coin: p.payout_coin, network: p.payout_network, address: p.payout_wallet_address }
          : null,
      walletUnlockedAt: p.wallet_unlocked_at,
    },
    referrer: referrer.data
      ? { id: referrer.data.id, email: referrer.data.email, name: referrer.data.full_name }
      : null,
    investment: i
      ? {
          status: i.status,
          packageName: i.packages?.name ?? "—",
          principal: num(i.principal_usd),
          accrued: num(i.accrued_cycle_profit_usd),
          withdrawable: num(i.withdrawable_balance_usd),
          pendingReferral: num(i.pending_referral_usd),
          targetPct: num(i.locked_target_return_pct),
          cycleDays: i.locked_cycle_days,
          activeDays: i.active_days_completed,
          cycleNumber: i.current_cycle_number,
          noticeDays: i.locked_exit_notice_days,
          activatedAt: i.activated_at,
          exitUnlocksAt: i.exit_unlocks_at,
        }
      : null,
    deposits: (deps.data ?? []).map((d) => ({
      id: d.id,
      createdAt: d.created_at,
      type: d.deposit_type,
      status: d.status,
      packageName: d.packages?.name ?? "—",
      coin: d.coin_symbol,
      network: d.network,
      claimed: num(d.claimed_usd_amount),
      confirmed: d.confirmed_usd_amount == null ? null : num(d.confirmed_usd_amount),
      txid: d.txid,
      reason: d.rejection_reason,
    })),
    withdrawals: (wds.data ?? []).map((w) => ({
      id: w.id,
      requestedAt: w.requested_at,
      type: w.withdrawal_type,
      status: w.status,
      gross: num(w.gross_usd_amount),
      net: num(w.net_usd_amount),
      coin: w.payout_coin,
      network: w.payout_network,
      txid: w.outgoing_txid,
      reason: w.rejection_reason,
    })),
    ledger: (ledger.data ?? []).map((l) => ({
      id: l.id,
      createdAt: l.created_at,
      bucket: l.bucket,
      direction: l.direction,
      amount: num(l.amount_usd),
      balanceAfter: l.balance_after_usd == null ? null : num(l.balance_after_usd),
      event: l.event_type,
      note: l.note,
      by: l.created_by ? (authors.get(l.created_by) ?? "Admin") : null,
    })),
    kyc: (kyc.data ?? []).map((k, n) => ({
      id: k.id,
      status: k.status,
      legalName: k.legal_full_name,
      dob: k.dob,
      country: k.country,
      idType: k.id_type,
      submittedAt: k.submitted_at,
      rejectionReason: k.rejection_reason,
      docs:
        n === 0
          ? [
              ...doc("ID front", k.front_doc_path),
              ...doc("ID back", k.back_doc_path),
              ...doc("Selfie with ID", k.selfie_doc_path),
            ]
          : [],
    })),
    referrals: (refs.data ?? []).map((r) => ({
      id: r.id,
      email: r.email,
      name: r.full_name,
      joinedAt: r.created_at,
    })),
    flags: (flags.data ?? []).map((f) => ({
      flag: f.flag,
      relation: f.relation,
      otherId: f.other_user_id,
      otherEmail: f.other_email,
    })),
    hiddenTiers: (hidden.data ?? []).map((h) => ({
      id: h.id,
      name: h.name,
      granted: granted.has(h.id),
    })),
  };
}
