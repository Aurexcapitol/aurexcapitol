import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/features/auth/session";
import { PageHead } from "@/features/packages/page-head";
import { SectionHead } from "@/features/settings/parts";
import { CATEGORY_LABEL, getSupportHome } from "@/features/support/data";
import { NewTicketForm } from "@/features/support/new-ticket-form";
import { TicketStatusMark, when } from "@/features/support/parts";

export const metadata: Metadata = { title: "Support" };

const chatLink = "l-btn l-btn--secondary w-full justify-center";

export default async function SupportPage() {
  await requireUser("/dashboard/support");
  const d = await getSupportHome();
  const open = d.tickets.filter((t) => t.status === "OPEN" || t.status === "IN_PROGRESS").length;

  return (
    <>
      <PageHead
        index="06"
        label="Support"
        title="How can we help?"
        lede="Send us a request and we will reply here and by email, usually within one business day. Link the deposit or withdrawal it is about and we can look it up straight away."
      />

      <div className="mt-12 grid grid-cols-4 gap-x-4 md:mt-16 md:grid-cols-12 md:gap-x-6">
        <section aria-labelledby="new-title" className="col-span-4 md:col-span-7">
          <SectionHead index="A" id="new-title" title="New request" />
          <div className="mt-5">
            {open >= 5 ? (
              <p className="text-ink-2 border-rule border border-l-2 border-l-[var(--l-caution)] px-4 py-3 text-sm leading-relaxed">
                You have 5 open requests. Reply on one of them below, or wait until we resolve one,
                before opening another.
              </p>
            ) : (
              <NewTicketForm linkable={d.linkable} />
            )}
          </div>
        </section>

        <section
          aria-labelledby="talk-title"
          className="col-span-4 mt-16 md:col-span-4 md:col-start-9 md:mt-0"
        >
          <SectionHead index="B" id="talk-title" title="Other ways to reach us" />
          <div className="mt-5 flex flex-col gap-6">
            {d.vipChat ? (
              <div>
                <p className="text-ink text-sm font-medium">VIP chat</p>
                <p className="text-ink-2 mt-1 text-sm leading-relaxed">
                  Your tier includes a direct line to the desk.
                </p>
                <div className="mt-3 flex flex-col gap-2">
                  {d.vipChat.whatsapp ? (
                    <a
                      href={d.vipChat.whatsapp}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={chatLink}
                    >
                      Chat on WhatsApp
                    </a>
                  ) : null}
                  {d.vipChat.telegram ? (
                    <a
                      href={d.vipChat.telegram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={chatLink}
                    >
                      Chat on Telegram
                    </a>
                  ) : null}
                </div>
              </div>
            ) : null}
            {d.supportEmail ? (
              <div>
                <p className="text-ink text-sm font-medium">Email</p>
                <a
                  href={`mailto:${d.supportEmail}`}
                  className="text-ink mt-1 inline-block text-sm break-all underline decoration-1 underline-offset-4"
                >
                  {d.supportEmail}
                </a>
              </div>
            ) : null}
            <div className="border-rule border-t pt-4">
              <p className="text-ink text-sm font-medium">Stay safe</p>
              <p className="text-ink-2 mt-1 text-sm leading-relaxed">
                We will never ask for your password, 2FA codes or seed phrase, and we never send
                deposit addresses by chat. Only use the addresses shown in your dashboard.
              </p>
            </div>
          </div>
        </section>
      </div>

      <section aria-labelledby="list-title" className="mt-16 md:mt-24">
        <SectionHead
          index="C"
          id="list-title"
          title="Your requests"
          aside={
            d.tickets.length ? (
              <span className="text-ink-3 text-sm">{d.tickets.length}</span>
            ) : undefined
          }
        />
        {d.tickets.length === 0 ? (
          <p className="text-ink-3 mt-5 text-sm">No requests yet.</p>
        ) : (
          <ul className="mt-2">
            {d.tickets.map((t) => (
              <li key={t.id} className="border-rule border-b">
                <Link
                  href={`/dashboard/support/${t.id}`}
                  className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-1 py-4 hover:bg-[color-mix(in_srgb,var(--l-ink)_4%,transparent)] md:grid-cols-[1fr_200px_160px_auto] md:px-2"
                >
                  <span className="text-ink min-w-0 truncate text-sm font-medium">{t.subject}</span>
                  <span className="justify-self-end md:order-last">
                    <TicketStatusMark status={t.status} />
                  </span>
                  <span className="text-ink-2 text-xs md:text-sm">
                    {CATEGORY_LABEL[t.category]}
                  </span>
                  <span className="text-ink-3 justify-self-end text-xs tabular-nums md:justify-self-start md:text-sm">
                    {when.format(new Date(t.lastMessageAt))} UTC
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
