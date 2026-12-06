import type { Metadata } from "next";
import { ArrowLeft, Paperclip } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminReply, StatusPicker } from "@/features/admin/ticket-tools";
import { requireAdmin } from "@/features/auth/session";
import { PageHead } from "@/features/packages/page-head";
import { CATEGORY_LABEL, getTicketThread } from "@/features/support/data";
import { LiveThread } from "@/features/support/live-thread";
import { when } from "@/features/support/parts";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Support request" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminTicketPage({ params }: PageProps<"/admin/support/[ticketId]">) {
  const { ticketId } = await params;
  await requireAdmin(`/admin/support/${ticketId}`);
  if (!UUID.test(ticketId)) notFound();
  const t = await getTicketThread(ticketId);
  if (!t) notFound();

  const supabase = await createClient();
  const { data: owner } = await supabase
    .from("tickets")
    .select("profiles!tickets_user_id_fkey(full_name, email, kyc_status)")
    .eq("id", ticketId)
    .single();
  const investor = owner?.profiles;

  return (
    <>
      <LiveThread ticketId={t.id} />
      <PageHead
        index="01"
        label="Support"
        title={t.subject}
        back={
          <Link
            href="/admin?tab=tickets"
            className="text-ink-2 hover:text-ink inline-flex items-center gap-2 text-sm tracking-normal normal-case"
          >
            <ArrowLeft aria-hidden className="size-4" />
            Support queue
          </Link>
        }
      />

      <div className="mt-12 grid grid-cols-4 gap-x-4 md:mt-16 md:grid-cols-12 md:gap-x-6">
        <aside className="col-span-4 md:col-span-3">
          <div className="border-ink flex flex-col gap-5 border-t-2 pt-4">
            <StatusPicker key={t.status} ticketId={t.id} status={t.status} />
            <dl className="flex flex-col gap-4">
              <div>
                <dt className="text-ink-3 t-index">Investor</dt>
                <dd className="text-ink mt-1 text-sm">
                  {investor?.full_name || "—"}
                  <span className="text-ink-2 block break-all">{investor?.email}</span>
                  <span className="text-ink-3 block text-xs">
                    KYC {investor?.kyc_status.replace("_", " ").toLowerCase()}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-ink-3 t-index">Topic</dt>
                <dd className="text-ink mt-1 text-sm">{CATEGORY_LABEL[t.category]}</dd>
              </div>
              {t.related ? (
                <div>
                  <dt className="text-ink-3 t-index">Linked to</dt>
                  <dd className="text-ink mt-1 text-sm">{t.related}</dd>
                </div>
              ) : null}
              <div>
                <dt className="text-ink-3 t-index">Opened</dt>
                <dd className="text-ink-2 mt-1 text-sm tabular-nums">
                  {when.format(new Date(t.createdAt))} UTC
                </dd>
              </div>
            </dl>
          </div>
        </aside>

        <div className="col-span-4 mt-12 md:col-span-8 md:col-start-5 md:mt-0">
          <ol aria-label="Conversation" className="border-ink border-t-2">
            {t.messages.map((m) => (
              <li
                key={m.id}
                className={cn(
                  "border-rule border-b py-5",
                  m.fromStaff && "border-l-2 border-l-[var(--l-signal-mark)] pl-4",
                )}
              >
                <p className="flex items-baseline justify-between gap-4">
                  <span className="text-ink text-sm font-medium">
                    {m.fromStaff ? "Aurex support" : investor?.full_name || "Investor"}
                  </span>
                  <time
                    dateTime={m.createdAt}
                    className="text-ink-3 text-xs whitespace-nowrap tabular-nums"
                  >
                    {when.format(new Date(m.createdAt))} UTC
                  </time>
                </p>
                <p className="text-ink-2 mt-2 text-sm leading-relaxed break-words whitespace-pre-wrap">
                  {m.body}
                </p>
                {m.attachment ? (
                  <a
                    href={m.attachment.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-ink mt-3 inline-flex items-center gap-2 text-sm underline decoration-1 underline-offset-4"
                  >
                    <Paperclip aria-hidden className="size-4" />
                    {m.attachment.name}
                  </a>
                ) : null}
              </li>
            ))}
          </ol>
          <div className="mt-8">
            <AdminReply ticketId={t.id} closed={t.status === "CLOSED"} />
          </div>
        </div>
      </div>
    </>
  );
}
