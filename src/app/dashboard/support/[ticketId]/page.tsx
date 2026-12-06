import type { Metadata } from "next";
import { ArrowLeft, Paperclip } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/features/auth/session";
import { PageHead } from "@/features/packages/page-head";
import { Notice } from "@/features/settings/parts";
import { CATEGORY_LABEL, getTicketThread } from "@/features/support/data";
import { LiveThread } from "@/features/support/live-thread";
import { TicketStatusMark, when } from "@/features/support/parts";
import { ReplyForm } from "@/features/support/reply-form";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Support request" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function TicketPage({
  params,
  searchParams,
}: PageProps<"/dashboard/support/[ticketId]">) {
  const { ticketId } = await params;
  await requireUser(`/dashboard/support/${ticketId}`);
  if (!UUID.test(ticketId)) notFound();
  const t = await getTicketThread(ticketId);
  if (!t) notFound();
  const sent = (await searchParams).sent === "1";

  return (
    <>
      <LiveThread ticketId={t.id} />
      <PageHead
        index="06"
        label="Support"
        title={t.subject}
        back={
          <Link
            href="/dashboard/support"
            className="text-ink-2 hover:text-ink inline-flex items-center gap-2 text-sm tracking-normal normal-case"
          >
            <ArrowLeft aria-hidden className="size-4" />
            All requests
          </Link>
        }
      />

      <div className="mt-12 grid grid-cols-4 gap-x-4 md:mt-16 md:grid-cols-12 md:gap-x-6">
        <aside className="col-span-4 md:col-span-3">
          <dl className="border-ink grid grid-cols-2 gap-x-4 gap-y-4 border-t-2 pt-4 md:grid-cols-1">
            <div>
              <dt className="text-ink-3 t-index">Status</dt>
              <dd className="mt-1">
                <TicketStatusMark status={t.status} />
              </dd>
            </div>
            <div>
              <dt className="text-ink-3 t-index">Topic</dt>
              <dd className="text-ink mt-1 text-sm">{CATEGORY_LABEL[t.category]}</dd>
            </div>
            {t.related ? (
              <div className="col-span-2 md:col-span-1">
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
        </aside>

        <div className="col-span-4 mt-12 md:col-span-8 md:col-start-5 md:mt-0">
          {sent ? (
            <Notice tone="ok" title="Request sent" className="mb-6">
              We have your request and will reply here. You will also get an email when we do.
            </Notice>
          ) : null}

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
                    {m.fromStaff ? "Aurex support" : "You"}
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
            {t.status === "CLOSED" ? (
              <p className="text-ink-2 text-sm">
                This request is closed.{" "}
                <Link
                  href="/dashboard/support"
                  className="text-ink underline decoration-1 underline-offset-4"
                >
                  Open a new one
                </Link>{" "}
                if you still need help.
              </p>
            ) : (
              <ReplyForm ticketId={t.id} reopens={t.status === "RESOLVED"} />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
