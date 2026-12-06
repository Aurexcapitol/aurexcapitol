import "server-only";

import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import {
  BUCKET_LABEL,
  EVENT_LABEL,
  type LedgerBucket,
  type LedgerEvent,
} from "@/features/dashboard/ledger-labels";

// Filterable view over the append-only ledger (spec 2.4, 3.12). Read through
// the admin's own session (RLS: admin reads all rows). Shared by the page and
// the CSV export so both apply exactly the same filters.

export const LEDGER_PAGE_SIZE = 100;
const EXPORT_CAP = 50_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type LedgerFilters = {
  q: string;
  user: string;
  event: LedgerEvent | "";
  bucket: LedgerBucket | "";
  direction: "CREDIT" | "DEBIT" | "";
  from: string;
  to: string;
  page: number;
};

export function parseLedgerFilters(
  sp: Record<string, string | string[] | undefined>,
): LedgerFilters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const event = one("event");
  const bucket = one("bucket");
  const direction = one("direction");
  return {
    q: one("q").slice(0, 100),
    user: UUID.test(one("user")) ? one("user") : "",
    event: event in EVENT_LABEL ? (event as LedgerEvent) : "",
    bucket: bucket in BUCKET_LABEL ? (bucket as LedgerBucket) : "",
    direction: direction === "CREDIT" || direction === "DEBIT" ? direction : "",
    from: DATE.test(one("from")) ? one("from") : "",
    to: DATE.test(one("to")) ? one("to") : "",
    page: Math.max(1, Number.parseInt(one("page") || "1", 10) || 1),
  };
}

/** Query-string form of the filters, without the page. */
export function filterQuery(f: LedgerFilters, extra: Record<string, string> = {}) {
  const sp = new URLSearchParams();
  for (const k of ["q", "user", "event", "bucket", "direction", "from", "to"] as const) {
    if (f[k]) sp.set(k, f[k]);
  }
  for (const [k, v] of Object.entries(extra)) sp.set(k, v);
  return sp.toString();
}

export type LedgerEntry = {
  id: string;
  seq: number;
  createdAt: string;
  userId: string;
  investor: string;
  email: string;
  event: LedgerEvent;
  bucket: LedgerBucket;
  direction: "CREDIT" | "DEBIT";
  amount: number;
  balanceAfter: number | null;
  referenceId: string | null;
  note: string | null;
  by: string | null;
};

const COLUMNS =
  "id, seq, created_at, user_id, event_type, bucket, direction, amount_usd, balance_after_usd, reference_id, note, created_by, owner:profiles!ledger_transactions_user_id_fkey(email, full_name), author:profiles!ledger_transactions_created_by_fkey(email, full_name)";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Investors whose email or name matches the search, or null when no search. */
async function matchUsers(supabase: Supabase, f: LedgerFilters): Promise<string[] | null> {
  if (f.user) return [f.user];
  if (!f.q) return null;
  const like = `%${f.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const { data } = await supabase
    .from("profiles")
    .select("id")
    .or(`email.ilike.${JSON.stringify(like)},full_name.ilike.${JSON.stringify(like)}`)
    .limit(200);
  return (data ?? []).map((p) => p.id);
}

function buildQuery(supabase: Supabase, f: LedgerFilters, users: string[] | null, count: boolean) {
  let q = supabase
    .from("ledger_transactions")
    .select(COLUMNS, count ? { count: "exact" } : undefined)
    .order("seq", { ascending: false });
  if (users) q = q.in("user_id", users.length ? users : ["00000000-0000-0000-0000-000000000000"]);
  if (f.event) q = q.eq("event_type", f.event);
  if (f.bucket) q = q.eq("bucket", f.bucket);
  if (f.direction) q = q.eq("direction", f.direction);
  if (f.from) q = q.gte("created_at", `${f.from}T00:00:00Z`);
  if (f.to) q = q.lt("created_at", nextDay(f.to));
  return q;
}

function nextDay(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
}

type Row = Database["public"]["Tables"]["ledger_transactions"]["Row"] & {
  owner: { email: string; full_name: string | null } | null;
  author: { email: string; full_name: string | null } | null;
};

function toEntry(r: Row): LedgerEntry {
  return {
    id: r.id,
    seq: r.seq,
    createdAt: r.created_at,
    userId: r.user_id,
    investor: r.owner?.full_name || r.owner?.email || "—",
    email: r.owner?.email ?? "",
    event: r.event_type,
    bucket: r.bucket,
    direction: r.direction,
    amount: Number(r.amount_usd),
    balanceAfter: r.balance_after_usd === null ? null : Number(r.balance_after_usd),
    referenceId: r.reference_id,
    note: r.note,
    by: r.author ? r.author.full_name || r.author.email : null,
  };
}

export async function listLedger(
  f: LedgerFilters,
): Promise<{ rows: LedgerEntry[]; total: number; userLabel: string | null }> {
  const supabase = await createClient();
  const users = await matchUsers(supabase, f);
  const offset = (f.page - 1) * LEDGER_PAGE_SIZE;
  const { data, count, error } = await buildQuery(supabase, f, users, true).range(
    offset,
    offset + LEDGER_PAGE_SIZE - 1,
  );
  if (error) throw new Error(`ledger read failed: ${error.message}`);
  let userLabel: string | null = null;
  if (f.user) {
    const { data: p } = await supabase
      .from("profiles")
      .select("email, full_name")
      .eq("id", f.user)
      .maybeSingle();
    userLabel = p ? p.full_name || p.email : "Unknown investor";
  }
  return { rows: ((data ?? []) as unknown as Row[]).map(toEntry), total: count ?? 0, userLabel };
}

/** Every matching row, oldest first, for CSV export (capped). */
export async function exportLedger(
  f: LedgerFilters,
): Promise<{ rows: LedgerEntry[]; capped: boolean }> {
  const supabase = await createClient();
  const users = await matchUsers(supabase, f);
  const rows: LedgerEntry[] = [];
  const PAGE = 1000;
  for (let offset = 0; offset < EXPORT_CAP; offset += PAGE) {
    const { data, error } = await buildQuery(supabase, f, users, false).range(
      offset,
      offset + PAGE - 1,
    );
    if (error) throw new Error(`ledger export failed: ${error.message}`);
    const page = ((data ?? []) as unknown as Row[]).map(toEntry);
    rows.push(...page);
    if (page.length < PAGE) return { rows: rows.reverse(), capped: false };
  }
  return { rows: rows.reverse(), capped: true };
}

// ---- CSV ----------------------------------------------------------------------------------

/** RFC 4180 quoting, plus a leading ' on cells a spreadsheet would run as a formula. */
export function csvCell(v: string | number | null | undefined) {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: LedgerEntry[]) {
  const head = [
    "seq",
    "created_at_utc",
    "investor_email",
    "investor_name",
    "event",
    "bucket",
    "direction",
    "amount_usd",
    "balance_after_usd",
    "reference_id",
    "note",
    "created_by",
  ];
  const lines = rows.map((r) =>
    [
      r.seq,
      r.createdAt,
      r.email,
      r.investor,
      r.event,
      r.bucket,
      r.direction,
      r.amount.toFixed(2),
      r.balanceAfter === null ? "" : r.balanceAfter.toFixed(2),
      r.referenceId,
      r.note,
      r.by,
    ]
      .map(csvCell)
      .join(","),
  );
  return [head.join(","), ...lines].join("\r\n") + "\r\n";
}
