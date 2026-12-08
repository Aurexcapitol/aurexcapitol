import "server-only";

import { createClient } from "@/lib/supabase/server";

const num = (v: string | number | null | undefined) =>
  v === null || v === undefined ? 0 : Number(v);

export type Visibility = "PUBLIC" | "SOLD_OUT" | "HIDDEN_INVITE";

export type AdminTier = {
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
  visibility: Visibility;
  sortOrder: number;
  updatedAt: string;
  stats: {
    investors: number;
    principal: number;
    grandfathered: number;
    pendingDeposits: number;
    invited: number;
    hasHistory: boolean;
  };
};

const COLUMNS =
  "id, name, badge, description, min_deposit, max_deposit, cycle_days, target_return_pct, exit_notice_days, allowed_coins, is_vip, vip_chat_enabled, perks, visibility, sort_order, updated_at";

async function load(id?: string): Promise<AdminTier[]> {
  const supabase = await createClient();
  let q = supabase.from("packages").select(COLUMNS).order("sort_order").order("min_deposit");
  if (id) q = q.eq("id", id);
  const [{ data, error }, stats] = await Promise.all([q, supabase.rpc("admin_package_stats")]);
  if (error) throw new Error(`packages failed: ${error.message}`);
  if (stats.error) throw new Error(`admin_package_stats failed: ${stats.error.message}`);
  const byId = new Map((stats.data ?? []).map((s) => [s.package_id, s]));
  return (data ?? []).map((p) => {
    const s = byId.get(p.id);
    return {
      id: p.id,
      name: p.name,
      badge: p.badge,
      description: p.description,
      minDeposit: num(p.min_deposit),
      maxDeposit: p.max_deposit === null ? null : num(p.max_deposit),
      cycleDays: p.cycle_days,
      targetPct: num(p.target_return_pct),
      exitNoticeDays: p.exit_notice_days,
      coins: p.allowed_coins,
      isVip: p.is_vip,
      vipChat: p.vip_chat_enabled,
      perks: Array.isArray(p.perks)
        ? p.perks.filter((x): x is string => typeof x === "string")
        : [],
      visibility: p.visibility,
      sortOrder: p.sort_order,
      updatedAt: p.updated_at,
      stats: {
        investors: Number(s?.investors ?? 0),
        principal: num(s?.principal_usd),
        grandfathered: Number(s?.grandfathered ?? 0),
        pendingDeposits: Number(s?.pending_deposits ?? 0),
        invited: Number(s?.invited ?? 0),
        hasHistory: s?.has_history ?? false,
      },
    };
  });
}

export function listTiers() {
  return load();
}

/** The fields the tier form needs about the other tiers (placement, suggestions). */
export function toTierRefs(tiers: AdminTier[], exceptId?: string) {
  return tiers
    .filter((t) => t.id !== exceptId)
    .map((t) => ({
      id: t.id,
      name: t.name,
      sortOrder: t.sortOrder,
      minDeposit: t.minDeposit,
      perks: t.perks,
    }));
}

export async function getTier(id: string): Promise<AdminTier | null> {
  return (await load(id))[0] ?? null;
}

/** Locked terms still held by investors on this tier, for the grandfathering note. */
export async function getLockedTerms(packageId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("investments")
    .select("locked_target_return_pct, locked_cycle_days, locked_exit_notice_days")
    .eq("package_id", packageId)
    .in("status", ["ACTIVE", "EXIT_PENDING"]);
  const groups = new Map<string, { pct: number; cycle: number; notice: number; count: number }>();
  for (const r of data ?? []) {
    const pct = num(r.locked_target_return_pct);
    const key = `${pct}|${r.locked_cycle_days}|${r.locked_exit_notice_days}`;
    const g = groups.get(key) ?? {
      pct,
      cycle: r.locked_cycle_days,
      notice: r.locked_exit_notice_days,
      count: 0,
    };
    g.count += 1;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}
