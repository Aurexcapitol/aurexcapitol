import "server-only";
import { createPublicClient } from "@/lib/supabase/public";
import type { EstimatorPackage } from "./estimator";
import { log, serializeError } from "@/lib/log";

export type LandingPackage = EstimatorPackage & {
  badge: string | null;
  description: string | null;
  exitNoticeDays: number;
  allowedCoins: string[];
  isVip: boolean;
  perks: string[];
};

export type LandingPayout = {
  id: string;
  displayName: string;
  amountUsd: number;
  coin: string;
  network: string;
  paidAt: string;
  txid: string;
  explorerUrl: string | null;
};

export type LandingTestimonial = {
  id: string;
  author: string;
  location: string | null;
  body: string;
};

export type LandingData = {
  packages: LandingPackage[];
  payouts: LandingPayout[];
  testimonials: LandingTestimonial[];
  footer: { entity: string | null; jurisdiction: string | null; supportEmail: string };
};

const DEFAULT_SUPPORT_EMAIL = "support@aurexcapitol.com";

/**
 * Everything the public landing page shows, read with the anonymous key.
 * Each query degrades on its own: a failing feed hides its section instead
 * of taking the page down. Nothing here is ever fabricated.
 */
export async function getLandingData(): Promise<LandingData> {
  let supabase: ReturnType<typeof createPublicClient>;
  try {
    supabase = createPublicClient();
  } catch (error) {
    log.error("landing.env_missing", { err: serializeError(error) });
    return { packages: [], payouts: [], testimonials: [], footer: emptyFooter() };
  }

  const [packagesRes, payoutsRes, testimonialsRes, settingsRes] = await Promise.all([
    supabase
      .from("packages")
      .select(
        "id, name, badge, description, min_deposit, max_deposit, cycle_days, target_return_pct, exit_notice_days, allowed_coins, is_vip, perks, visibility, sort_order",
      )
      .in("visibility", ["PUBLIC", "SOLD_OUT"])
      .order("sort_order", { ascending: true })
      .order("min_deposit", { ascending: true }),
    supabase.rpc("public_recent_payouts", { max_rows: 8 }),
    supabase
      .from("testimonials")
      .select("id, author_display_name, author_location, body, sort_order")
      .eq("is_published", true)
      .order("sort_order", { ascending: true })
      .limit(6),
    supabase
      .from("system_settings")
      .select("legal_entity_name, jurisdiction, support_email")
      .maybeSingle(),
  ]);

  for (const [name, res] of [
    ["packages", packagesRes],
    ["payouts", payoutsRes],
    ["testimonials", testimonialsRes],
    ["settings", settingsRes],
  ] as const) {
    if (res.error) log.error("landing.query.failed", { query: name, error: res.error.message });
  }

  const packages: LandingPackage[] = (packagesRes.data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    badge: p.badge,
    description: p.description,
    minDeposit: Number(p.min_deposit),
    maxDeposit: p.max_deposit === null ? null : Number(p.max_deposit),
    cycleDays: p.cycle_days,
    targetReturnPct: Number(p.target_return_pct),
    exitNoticeDays: p.exit_notice_days,
    allowedCoins: p.allowed_coins,
    isVip: p.is_vip,
    perks: Array.isArray(p.perks) ? p.perks.filter((x): x is string => typeof x === "string") : [],
    soldOut: p.visibility === "SOLD_OUT",
  }));

  const payouts: LandingPayout[] = (payoutsRes.data ?? []).map((w) => ({
    id: w.id,
    displayName: w.display_name,
    amountUsd: Number(w.amount_usd),
    coin: w.payout_coin,
    network: w.payout_network,
    paidAt: w.paid_at,
    txid: w.outgoing_txid,
    explorerUrl: safeHttpsUrl(w.explorer_url),
  }));

  const testimonials: LandingTestimonial[] = (testimonialsRes.data ?? []).map((t) => ({
    id: t.id,
    author: t.author_display_name,
    location: t.author_location,
    body: t.body,
  }));

  const s = settingsRes.data;
  return {
    packages,
    payouts,
    testimonials,
    footer: {
      entity: s?.legal_entity_name ?? null,
      jurisdiction: s?.jurisdiction ?? null,
      supportEmail: s?.support_email ?? DEFAULT_SUPPORT_EMAIL,
    },
  };
}

function emptyFooter(): LandingData["footer"] {
  return { entity: null, jurisdiction: null, supportEmail: DEFAULT_SUPPORT_EMAIL };
}

/** Explorer templates are admin-entered; only ever link out over https. */
function safeHttpsUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
