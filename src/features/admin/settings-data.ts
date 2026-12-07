import "server-only";

import { createClient } from "@/lib/supabase/server";

const num = (v: string | number | null | undefined) =>
  v === null || v === undefined ? 0 : Number(v);

export type GeneralSettings = {
  referralPct: number;
  minWithdrawal: number;
  feedEnabled: boolean;
  whatsappUrl: string;
  telegramUrl: string;
  legalName: string;
  jurisdiction: string;
  supportEmail: string;
  supportWhatsapp: string;
  supportTelegram: string;
  riskTermsVersion: string;
  updatedAt: string;
  updatedBy: string | null;
};

export type PayoutNetwork = {
  id: string;
  coin: "USDT" | "USDC";
  network: string;
  fee: number;
  explorerUrl: string;
  active: boolean;
  investors: number;
};

export type DepositWallet = {
  id: string;
  coin: "USDT" | "USDC" | "BTC" | "ETH";
  network: string;
  address: string;
  instructions: string;
  scope: "STANDARD_AND_VIP" | "VIP_ONLY";
  active: boolean;
  deposits: number;
};

export type FeedPayout = {
  id: string;
  name: string;
  email: string;
  net: number;
  coin: string;
  network: string;
  paidAt: string;
  shown: boolean;
};

export type Testimonial = {
  id: string;
  investorEmail: string;
  name: string;
  location: string;
  body: string;
  rating: number | null;
  consentDate: string;
  published: boolean;
  sortOrder: number;
};

export type SettingsPage = {
  /** UTC date of this read (YYYY-MM-DD), the latest allowed consent date. */
  today: string;
  general: GeneralSettings;
  networks: PayoutNetwork[];
  wallets: DepositWallet[];
  feed: FeedPayout[];
  testimonials: Testimonial[];
};

/** Public feed mask, mirrored from mask_display_name() for the preview. */
export function maskName(name: string | null) {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  if (!first) return "Investor";
  if (first.length <= 2) return `${first[0]}***`;
  return `${first[0]}***${first[first.length - 1]}`;
}

export async function getSettingsPage(): Promise<SettingsPage> {
  const supabase = await createClient();
  const [s, nets, wallets, payoutUsers, deps, feed, tms] = await Promise.all([
    supabase.rpc("admin_get_settings"),
    supabase.from("payout_networks").select("*").order("coin_symbol").order("network"),
    supabase.from("deposit_wallets").select("*").order("coin_symbol").order("network"),
    supabase
      .from("profiles")
      .select("payout_coin, payout_network")
      .not("payout_wallet_address", "is", null),
    supabase.from("deposits").select("coin_symbol, network"),
    supabase
      .from("withdrawals")
      .select(
        "id, net_usd_amount, payout_coin, payout_network, paid_at, show_on_homepage, profiles!withdrawals_user_id_fkey(full_name, email)",
      )
      .eq("status", "PAID")
      .order("paid_at", { ascending: false })
      .limit(20),
    supabase
      .from("testimonials")
      .select("*, profiles(email)")
      .order("sort_order")
      .order("created_at"),
  ]);
  if (s.error || !s.data) throw new Error(`admin_get_settings failed: ${s.error?.message}`);
  for (const r of [nets, wallets, payoutUsers, deps, feed, tms]) {
    if (r.error) throw new Error(`settings read failed: ${r.error.message}`);
  }
  const g = s.data as Record<string, string | number | boolean | null>;

  const users = new Map<string, number>();
  for (const p of payoutUsers.data ?? []) {
    const k = `${p.payout_coin}|${p.payout_network}`;
    users.set(k, (users.get(k) ?? 0) + 1);
  }
  const depCount = new Map<string, number>();
  for (const d of deps.data ?? []) {
    const k = `${d.coin_symbol}|${d.network}`;
    depCount.set(k, (depCount.get(k) ?? 0) + 1);
  }

  return {
    today: new Date().toISOString().slice(0, 10),
    general: {
      referralPct: num(g.referral_commission_pct as string),
      minWithdrawal: num(g.min_withdrawal_usd as string),
      feedEnabled: Boolean(g.homepage_feed_enabled),
      whatsappUrl: (g.vip_chat_whatsapp_url as string | null) ?? "",
      telegramUrl: (g.vip_chat_telegram_url as string | null) ?? "",
      legalName: (g.legal_entity_name as string | null) ?? "",
      jurisdiction: (g.jurisdiction as string | null) ?? "",
      supportEmail: String(g.support_email ?? ""),
      supportWhatsapp: (g.support_whatsapp_url as string | null) ?? "",
      supportTelegram: (g.support_telegram_url as string | null) ?? "",
      riskTermsVersion: String(g.risk_terms_version ?? ""),
      updatedAt: String(g.updated_at),
      updatedBy: (g.updated_by_name as string | null) ?? null,
    },
    networks: (nets.data ?? []).map((n) => ({
      id: n.id,
      coin: n.coin_symbol as PayoutNetwork["coin"],
      network: n.network,
      fee: num(n.flat_fee_usd),
      explorerUrl: n.explorer_tx_url ?? "",
      active: n.is_active,
      investors: users.get(`${n.coin_symbol}|${n.network}`) ?? 0,
    })),
    wallets: (wallets.data ?? []).map((w) => ({
      id: w.id,
      coin: w.coin_symbol as DepositWallet["coin"],
      network: w.network,
      address: w.wallet_address,
      instructions: w.instructions ?? "",
      scope: w.tier_scope,
      active: w.is_active,
      deposits: depCount.get(`${w.coin_symbol}|${w.network}`) ?? 0,
    })),
    feed: (feed.data ?? []).map((w) => ({
      id: w.id,
      name: w.profiles?.full_name || w.profiles?.email || "Investor",
      email: w.profiles?.email ?? "",
      net: num(w.net_usd_amount),
      coin: w.payout_coin,
      network: w.payout_network,
      paidAt: w.paid_at ?? "",
      shown: w.show_on_homepage,
    })),
    testimonials: (tms.data ?? []).map((t) => ({
      id: t.id,
      investorEmail: t.profiles?.email ?? "",
      name: t.author_display_name,
      location: t.author_location ?? "",
      body: t.body,
      rating: t.rating,
      consentDate: t.consent_recorded_at.slice(0, 10),
      published: t.is_published,
      sortOrder: t.sort_order,
    })),
  };
}
