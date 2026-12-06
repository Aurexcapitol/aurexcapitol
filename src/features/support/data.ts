import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type TicketCategory = Database["public"]["Enums"]["ticket_category"];
export type TicketStatus = Database["public"]["Enums"]["ticket_status"];

export const CATEGORY_LABEL: Record<TicketCategory, string> = {
  DEPOSIT: "Deposit",
  WITHDRAWAL: "Withdrawal",
  CAPITAL_EXIT: "Capital exit",
  KYC: "Identity verification",
  ACCOUNT: "Account and security",
  REFERRAL: "Referrals",
  OTHER: "Something else",
};

const num = (v: string | number | null | undefined) =>
  v === null || v === undefined ? 0 : Number(v);

export type TicketSummary = {
  id: string;
  subject: string;
  category: TicketCategory;
  status: TicketStatus;
  lastMessageAt: string;
  createdAt: string;
};

export type LinkableTx = { value: string; label: string; group: "Deposits" | "Withdrawals" };

export type SupportHome = {
  tickets: TicketSummary[];
  linkable: LinkableTx[];
  vipChat: { whatsapp: string | null; telegram: string | null } | null;
  supportEmail: string | null;
};

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });

const STATUS_WORD: Record<string, string> = {
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
  PAID: "paid",
};

/** Only http(s) links reach the page; anything else is dropped. */
function safeUrl(v: string | null | undefined): string | null {
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export async function getSupportHome(): Promise<SupportHome> {
  const supabase = await createClient();
  const [tickets, deposits, withdrawals, vip, settings] = await Promise.all([
    supabase
      .from("tickets")
      .select("id, subject, category, status, last_message_at, created_at")
      .order("last_message_at", { ascending: false })
      .limit(50),
    supabase
      .from("deposits")
      .select("id, created_at, claimed_usd_amount, coin_symbol, status")
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("withdrawals")
      .select("id, requested_at, net_usd_amount, withdrawal_type, status")
      .order("requested_at", { ascending: false })
      .limit(15),
    supabase.rpc("my_vip_chat"),
    supabase.from("system_settings").select("support_email").limit(1).maybeSingle(),
  ]);

  const v = vip.data?.[0];
  const whatsapp = safeUrl(v?.whatsapp_url);
  const telegram = safeUrl(v?.telegram_url);

  return {
    tickets: (tickets.data ?? []).map((t) => ({
      id: t.id,
      subject: t.subject,
      category: t.category,
      status: t.status,
      lastMessageAt: t.last_message_at,
      createdAt: t.created_at,
    })),
    linkable: [
      ...(deposits.data ?? []).map((d) => ({
        value: `d:${d.id}`,
        group: "Deposits" as const,
        label: `${shortDate(d.created_at)} · $${num(d.claimed_usd_amount).toFixed(2)} ${d.coin_symbol} · ${STATUS_WORD[d.status] ?? d.status}`,
      })),
      ...(withdrawals.data ?? []).map((w) => ({
        value: `w:${w.id}`,
        group: "Withdrawals" as const,
        label: `${shortDate(w.requested_at)} · $${num(w.net_usd_amount).toFixed(2)} ${w.withdrawal_type === "CAPITAL_EXIT" ? "capital exit" : "profit"} · ${STATUS_WORD[w.status] ?? w.status}`,
      })),
    ],
    vipChat: whatsapp || telegram ? { whatsapp, telegram } : null,
    supportEmail: settings.data?.support_email ?? null,
  };
}

export type ThreadMessage = {
  id: string;
  fromStaff: boolean;
  body: string;
  createdAt: string;
  attachment: { url: string; name: string } | null;
};

export type TicketThread = TicketSummary & {
  related: string | null;
  messages: ThreadMessage[];
};

/**
 * One ticket with its messages, read as the investor (RLS proves ownership).
 * Attachments get 15-minute signed URLs (spec 3.13); nothing is public.
 */
export async function getTicketThread(ticketId: string): Promise<TicketThread | null> {
  const supabase = await createClient();
  const { data: t } = await supabase
    .from("tickets")
    .select(
      "id, user_id, subject, category, status, last_message_at, created_at, deposits(created_at, claimed_usd_amount, coin_symbol), withdrawals(requested_at, net_usd_amount, withdrawal_type)",
    )
    .eq("id", ticketId)
    .maybeSingle();
  if (!t) return null;

  const { data: msgs } = await supabase
    .from("ticket_messages")
    .select("id, sender_id, body, attachment_path, created_at")
    .eq("ticket_id", t.id)
    .order("created_at", { ascending: true });

  const paths = (msgs ?? []).map((m) => m.attachment_path).filter((p): p is string => !!p);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await createAdminClient()
      .storage.from("ticket-attachments")
      .createSignedUrls(paths, 15 * 60);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }

  const d = t.deposits;
  const w = t.withdrawals;
  return {
    id: t.id,
    subject: t.subject,
    category: t.category,
    status: t.status,
    lastMessageAt: t.last_message_at,
    createdAt: t.created_at,
    related: d
      ? `Deposit · ${shortDate(d.created_at)} · $${num(d.claimed_usd_amount).toFixed(2)} ${d.coin_symbol}`
      : w
        ? `${w.withdrawal_type === "CAPITAL_EXIT" ? "Capital exit" : "Withdrawal"} · ${shortDate(w.requested_at)} · $${num(w.net_usd_amount).toFixed(2)}`
        : null,
    messages: (msgs ?? []).map((m) => ({
      id: m.id,
      fromStaff: m.sender_id !== t.user_id,
      body: m.body,
      createdAt: m.created_at,
      attachment:
        m.attachment_path && signed.has(m.attachment_path)
          ? {
              url: signed.get(m.attachment_path)!,
              name: `attachment.${m.attachment_path.split(".").pop() ?? "file"}`,
            }
          : null,
    })),
  };
}
