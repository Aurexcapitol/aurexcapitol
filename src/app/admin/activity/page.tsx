import type { Metadata } from "next";
import Link from "next/link";
import {
  ACTION_GROUPS,
  ACTIVITY_PAGE_SIZE,
  GROUP_LABEL,
  listActivity,
  listAdmins,
  listAlerts,
  parseActivityFilters,
  type ActionGroup,
  type ActivityFilters,
} from "@/features/admin/activity-data";
import { requireAdmin } from "@/features/auth/session";
import { PageHead } from "@/features/packages/page-head";
import { SectionHead, StatusMark } from "@/features/settings/parts";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Activity" };

const when = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

type View = "log" | "alerts";

function href(view: View, f: Partial<ActivityFilters>) {
  const sp = new URLSearchParams();
  if (view === "alerts") sp.set("view", "alerts");
  if (view === "log" && f.admin) sp.set("admin", f.admin);
  if (view === "log" && f.group) sp.set("group", f.group);
  if (f.page && f.page > 1) sp.set("page", String(f.page));
  const s = sp.toString();
  return s ? `/admin/activity?${s}` : "/admin/activity";
}

function Pager({ view, f, total }: { view: View; f: ActivityFilters; total: number }) {
  const pages = Math.max(1, Math.ceil(total / ACTIVITY_PAGE_SIZE));
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-6 flex items-center justify-between text-sm">
      {f.page > 1 ? (
        <Link href={href(view, { ...f, page: f.page - 1 })} className="l-btn l-btn--quiet">
          ← Newer
        </Link>
      ) : (
        <span />
      )}
      <span className="text-ink-3">
        Page {f.page} of {pages}
      </span>
      {f.page < pages ? (
        <Link href={href(view, { ...f, page: f.page + 1 })} className="l-btn l-btn--quiet">
          Older →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

function Chip({
  active,
  href: to,
  children,
}: {
  active: boolean;
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-9 items-center rounded-full border px-3.5 text-sm whitespace-nowrap",
        active
          ? "border-transparent bg-(image:--a-grad) font-medium text-white shadow-[0_4px_14px_rgb(124_58_237/0.28)]"
          : "text-ink-2 hover:text-ink border-(--a-tint-border) bg-(--a-glass) hover:border-[#7c3aed]",
      )}
    >
      {children}
    </Link>
  );
}

export default async function ActivityPage({ searchParams }: PageProps<"/admin/activity">) {
  const { profile } = await requireAdmin("/admin/activity");
  const sp = await searchParams;
  const view: View = sp.view === "alerts" ? "alerts" : "log";
  const f = parseActivityFilters(sp);

  const [admins, log, alerts] = await Promise.all([
    listAdmins(),
    view === "log" ? listActivity(f) : null,
    view === "alerts" ? listAlerts(f.page) : null,
  ]);

  return (
    <>
      <PageHead
        index="06"
        label="Activity"
        title="Activity."
        lede="Who changed what, and what the system flagged. The audit trail is written by the database itself and cannot be edited or deleted."
      />

      <section aria-labelledby="team-title" className="mt-12 md:mt-16">
        <SectionHead index="A" id="team-title" title="Admin team" />
        <ul className="mt-3">
          {admins.map((a) => (
            <li
              key={a.id}
              className="border-rule flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b py-3"
            >
              <span className="min-w-0">
                <span className="text-ink text-sm font-medium">
                  {a.name}
                  {a.id === profile.id ? (
                    <span className="text-ink-3 font-normal"> (you)</span>
                  ) : null}
                </span>
                <span className="text-ink-3 block truncate text-xs">{a.email}</span>
              </span>
              <span className="flex items-center gap-4">
                <StatusMark tone="ok">
                  {a.totp ? "Authenticator app or email code" : "Email code"}
                </StatusMark>
                <Link
                  href={href("log", { admin: a.id })}
                  className="text-ink-2 hover:text-ink text-sm underline decoration-1 underline-offset-4"
                >
                  Actions
                </Link>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="feed-title" className="mt-16 md:mt-20">
        <SectionHead
          index="B"
          id="feed-title"
          title={view === "log" ? "Audit trail" : "System alerts"}
        />
        <nav aria-label="Activity views" className="border-rule mt-4 border-b">
          <ul className="flex gap-6">
            {(
              [
                ["log", "Audit trail"],
                ["alerts", "System alerts"],
              ] as const
            ).map(([v, label]) => (
              <li key={v}>
                <Link
                  href={href(v, {})}
                  aria-current={view === v ? "page" : undefined}
                  className={cn(
                    "-mb-px flex min-h-11 items-center border-b-2 text-sm",
                    view === v
                      ? "border-ink text-ink font-medium"
                      : "text-ink-2 hover:text-ink border-transparent",
                  )}
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {log ? (
          <>
            <div className="-mx-4 mt-4 overflow-x-auto px-4 md:mx-0 md:px-0">
              <div className="flex min-w-max gap-1">
                <Chip active={!f.group} href={href("log", { admin: f.admin })}>
                  Everything
                </Chip>
                {(Object.keys(ACTION_GROUPS) as ActionGroup[]).map((g) => (
                  <Chip
                    key={g}
                    active={f.group === g}
                    href={href("log", { admin: f.admin, group: g })}
                  >
                    {GROUP_LABEL[g]}
                  </Chip>
                ))}
              </div>
            </div>
            <p className="text-ink-3 mt-4 text-sm" aria-live="polite">
              {log.total} action{log.total === 1 ? "" : "s"}
              {f.admin ? (
                <>
                  {" "}
                  by {admins.find((a) => a.id === f.admin)?.name ?? "one admin"} ·{" "}
                  <Link
                    href={href("log", { group: f.group })}
                    className="underline underline-offset-4"
                  >
                    everyone
                  </Link>
                </>
              ) : null}
            </p>
            {log.entries.length ? (
              <ol className="mt-2">
                {log.entries.map((e) => (
                  <li
                    key={e.id}
                    className="border-rule grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-b py-3 md:grid-cols-[9rem_1fr_auto]"
                  >
                    <span className="text-ink-3 col-span-2 text-xs tabular-nums md:col-span-1 md:pt-0.5 md:text-sm">
                      {when.format(new Date(e.createdAt))} UTC
                    </span>
                    <span className="min-w-0">
                      <span className="text-ink text-sm">
                        <span className="font-medium">{e.label}</span>
                        {e.investor ? <span className="text-ink-2"> · {e.investor}</span> : null}
                      </span>
                      {e.summary ? (
                        <span className="text-ink-2 block text-sm break-words">{e.summary}</span>
                      ) : null}
                      <span className="text-ink-3 block text-xs">by {e.admin}</span>
                    </span>
                    {e.href ? (
                      <Link
                        href={e.href}
                        className="text-ink-2 hover:text-ink self-start text-sm underline decoration-1 underline-offset-4"
                      >
                        Open
                      </Link>
                    ) : (
                      <span />
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-ink-3 mt-4 text-sm">Nothing recorded for this filter.</p>
            )}
            <Pager view="log" f={f} total={log.total} />
          </>
        ) : null}

        {alerts ? (
          <>
            <p className="text-ink-3 mt-4 text-sm">
              Events raised for the operators. Each is also relayed to the Telegram admin chat when
              it is configured.
            </p>
            {alerts.entries.length ? (
              <ol className="mt-2">
                {alerts.entries.map((a) => (
                  <li
                    key={a.id}
                    className="border-rule grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-b py-3 md:grid-cols-[9rem_1fr_auto]"
                  >
                    <span className="text-ink-3 col-span-2 text-xs tabular-nums md:col-span-1 md:pt-0.5 md:text-sm">
                      {when.format(new Date(a.createdAt))} UTC
                    </span>
                    <span className="min-w-0">
                      <span
                        className={cn(
                          "text-sm font-medium",
                          a.critical ? "text-critical" : "text-ink",
                        )}
                      >
                        {a.label}
                      </span>
                      {a.who ? <span className="text-ink-2 text-sm"> · {a.who}</span> : null}
                      {a.detail ? (
                        <span className="text-ink-3 block text-xs break-words">{a.detail}</span>
                      ) : null}
                    </span>
                    <span className="self-start">
                      <StatusMark
                        tone={
                          a.delivery === "sent" ? "ok" : a.delivery === "failed" ? "bad" : "plain"
                        }
                      >
                        {a.delivery === "sent"
                          ? "Relayed"
                          : a.delivery === "failed"
                            ? "Relay failed"
                            : "Not relayed"}
                      </StatusMark>
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-ink-3 mt-4 text-sm">No alerts yet.</p>
            )}
            <Pager view="alerts" f={f} total={alerts.total} />
          </>
        ) : null}
      </section>
    </>
  );
}
