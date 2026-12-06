import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/features/auth/session";
import { MultiplierControl, PauseControl, RunNow } from "@/features/admin/controls";
import {
  getDepositQueue,
  getExitNotices,
  getKycQueue,
  getOverview,
  getPayoutQueue,
  getRecentRuns,
  getTicketQueue,
  QUEUE_TABS,
  type Overview,
  type QueueTab,
  type RunRow,
} from "@/features/admin/data";
import { DepositRow, KycRow, PayoutRow } from "@/features/admin/queue-items";
import { PageHead } from "@/features/packages/page-head";
import { SectionHead } from "@/features/settings/parts";
import { countryName } from "@/features/settings/countries";
import { CATEGORY_LABEL } from "@/features/support/data";
import { TicketStatusMark } from "@/features/support/parts";
import { cn, formatUsd } from "@/lib/utils";

export const metadata: Metadata = { title: "Command Center" };

const TAB_LABEL: Record<QueueTab, string> = {
  deposits: "Deposits",
  withdrawals: "Profit withdrawals",
  exits: "Capital exits",
  kyc: "KYC reviews",
  tickets: "Support",
};

const when = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

const RUN_LABEL: Record<string, string> = {
  RUNNING: "Running",
  SUCCESS: "Completed",
  SKIPPED_PAUSED: "Skipped (paused)",
  FAILED: "Failed",
};

function Figures({ o }: { o: Overview }) {
  const owed = o.withdrawableTotal + o.pendingPayoutsTotal;
  const forecast = o.cycleUnlocks7d.usd + o.exitUnlocks7d.usd;
  const run = o.todayRun;
  const figures = [
    {
      label: "Active principal",
      value: formatUsd(o.activePrincipal),
      note: `${o.activeInvestors} active investor${o.activeInvestors === 1 ? "" : "s"}`,
      lead: true,
    },
    {
      label: "Owed now",
      value: formatUsd(owed),
      note: `${formatUsd(o.withdrawableTotal)} withdrawable + ${formatUsd(o.pendingPayoutsTotal)} in payout queue`,
    },
    {
      label: "Next 7 days unlock",
      value: formatUsd(forecast),
      note: `${o.cycleUnlocks7d.count} cycle${o.cycleUnlocks7d.count === 1 ? "" : "s"} ending · ${o.exitUnlocks7d.count} exit${o.exitUnlocks7d.count === 1 ? "" : "s"} maturing (${formatUsd(o.exitUnlocks7d.usd)})`,
    },
    {
      label: "Today's 00:00 UTC run",
      value: run ? RUN_LABEL[run.status] : "Not run",
      note: run
        ? run.status === "FAILED"
          ? (run.error ?? "See the server log")
          : `${run.users_credited} credited · ${formatUsd(run.total_profit_usd)} profit`
        : o.lastRun
          ? `Last run ${o.lastRun.run_date}: ${RUN_LABEL[o.lastRun.status].toLowerCase()}`
          : "No run has been recorded yet",
      tone: run?.status === "FAILED" || !run ? "warn" : undefined,
    },
  ];

  return (
    <dl className="border-ink mt-12 grid grid-cols-1 border-t-2 sm:grid-cols-2 md:mt-16 xl:grid-cols-4">
      {figures.map((f, n) => (
        <div
          key={f.label}
          className={cn(
            "border-rule border-b py-5 xl:border-b-0 xl:pb-0",
            n % 2 === 1 && "sm:border-l sm:pl-6",
            n > 0 && "xl:border-l xl:pl-6",
          )}
        >
          <dt className="text-ink-3 text-xs">{f.label}</dt>
          <dd className="mt-3">
            <span
              className={cn(
                "text-ink block leading-none font-medium tracking-[-0.035em] tabular-nums",
                f.lead ? "text-[2.25rem] md:text-[2.75rem]" : "text-[1.75rem] md:text-[2rem]",
                f.tone === "warn" && "text-critical",
              )}
            >
              {f.value}
            </span>
            <span className="text-ink-3 mt-2 block text-xs leading-snug">{f.note}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Empty({ children }: { children: string }) {
  return <p className="text-ink-3 py-10 text-sm">{children}</p>;
}

async function Queue({ tab, now, o }: { tab: QueueTab; now: number; o: Overview }) {
  switch (tab) {
    case "deposits": {
      const items = await getDepositQueue();
      return items.length ? (
        <ul>
          {items.map((d) => (
            <DepositRow key={d.id} item={d} now={now} />
          ))}
        </ul>
      ) : (
        <Empty>No deposits waiting for review.</Empty>
      );
    }
    case "withdrawals": {
      const items = await getPayoutQueue("CYCLE_PROFIT");
      return items.length ? (
        <ul>
          {items.map((w) => (
            <PayoutRow key={w.id} item={w} now={now} />
          ))}
        </ul>
      ) : (
        <Empty>No profit withdrawals waiting to be sent.</Empty>
      );
    }
    case "exits": {
      const [payouts, notices] = await Promise.all([
        getPayoutQueue("CAPITAL_EXIT"),
        getExitNotices(),
      ]);
      return (
        <>
          {payouts.length ? (
            <ul>
              {payouts.map((w) => (
                <PayoutRow key={w.id} item={w} now={now} />
              ))}
            </ul>
          ) : (
            <Empty>No matured exits waiting to be paid.</Empty>
          )}
          <div className="mt-8">
            <p className="text-ink text-sm font-medium">
              In notice period{" "}
              <span className="text-ink-3 font-normal">({o.queues.exitsNoticed})</span>
            </p>
            <p className="text-ink-2 mt-1 text-sm">
              These become payouts above when their notice ends at a 00:00 UTC run.
            </p>
            {notices.length ? (
              <table className="mt-4 w-full text-sm">
                <thead className="text-ink-3 text-left text-xs">
                  <tr className="border-rule border-b">
                    <th className="py-2 font-normal">Investor</th>
                    <th className="py-2 font-normal">Tier</th>
                    <th className="py-2 text-right font-normal">Principal + accrued</th>
                    <th className="py-2 text-right font-normal">Unlocks</th>
                  </tr>
                </thead>
                <tbody>
                  {notices.map((n) => (
                    <tr key={n.userId} className="border-rule border-b">
                      <td className="text-ink py-3">
                        {n.investor.name}
                        <span className="text-ink-3 block text-xs">{n.investor.email}</span>
                      </td>
                      <td className="text-ink-2 py-3">{n.packageName}</td>
                      <td className="text-ink py-3 text-right tabular-nums">
                        {formatUsd(n.principal + n.accrued)}
                      </td>
                      <td className="text-ink-2 py-3 text-right tabular-nums">
                        {n.unlocksAt ? `${when.format(new Date(n.unlocksAt))} UTC` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
        </>
      );
    }
    case "kyc": {
      const items = await getKycQueue();
      return items.length ? (
        <ul>
          {items.map((k) => (
            <KycRow key={k.id} item={k} now={now} countryName={countryName(k.country)} />
          ))}
        </ul>
      ) : (
        <Empty>No identity documents waiting for review.</Empty>
      );
    }
    case "tickets": {
      const items = await getTicketQueue();
      return items.length ? (
        <ul>
          {items.map((t) => (
            <li key={t.id} className="border-rule border-b">
              <Link
                href={`/admin/support/${t.id}`}
                className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-1 py-4 hover:bg-[color-mix(in_srgb,var(--l-ink)_4%,transparent)] md:grid-cols-[1fr_220px_150px_auto] md:px-2"
              >
                <span className="min-w-0">
                  <span className="text-ink block truncate text-sm font-medium">{t.subject}</span>
                  <span className="text-ink-3 block truncate text-xs">
                    {t.investor.name} · {t.investor.email}
                  </span>
                </span>
                <span className="justify-self-end md:order-last">
                  <TicketStatusMark status={t.status} />
                </span>
                <span className="text-ink-2 text-xs md:text-sm">{CATEGORY_LABEL[t.category]}</span>
                <span className="text-ink-3 justify-self-end text-xs tabular-nums md:justify-self-start md:text-sm">
                  {when.format(new Date(t.lastMessageAt))} UTC
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>No open support requests.</Empty>
      );
    }
  }
}

function RunHistory({ o, runs }: { o: Overview; runs: RunRow[] }) {
  const failed = runs
    .filter((r) => r.status === "FAILED")
    .sort((a, b) => (a.run_date < b.run_date ? -1 : 1));
  const todayMissing = !o.todayRun;
  return (
    <div className="mt-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-ink text-sm font-medium">Run history</p>
          <p className="text-ink-3 mt-1 text-xs">
            The server runs each date a minute after 00:00 UTC and catches up missed dates on start.
            A failed date stops later dates until it is retried.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {failed.length ? <RunNow date={failed[0].run_date} retry /> : null}
          {!failed.length && todayMissing ? <RunNow date={o.today} retry={false} /> : null}
        </div>
      </div>
      {runs.length ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-ink-3 text-left text-xs">
              <tr className="border-rule border-b">
                <th className="py-2 pr-4 font-normal">Date</th>
                <th className="py-2 pr-4 font-normal">Result</th>
                <th className="py-2 pr-4 text-right font-normal">Credited</th>
                <th className="py-2 pr-4 text-right font-normal">Profit</th>
                <th className="py-2 pr-4 text-right font-normal">Referral</th>
                <th className="py-2 pr-4 text-right font-normal">Cycles ended</th>
                <th className="py-2 pr-4 text-right font-normal">Exits</th>
                <th className="py-2 font-normal">Trigger</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.run_date} className="border-rule border-b">
                  <td className="text-ink py-2.5 pr-4 tabular-nums">{r.run_date}</td>
                  <td
                    className={cn(
                      "py-2.5 pr-4",
                      r.status === "FAILED"
                        ? "text-critical"
                        : r.status === "SKIPPED_PAUSED"
                          ? "text-caution"
                          : "text-ink-2",
                    )}
                  >
                    {RUN_LABEL[r.status]}
                    {r.status === "FAILED" && r.error ? (
                      <span
                        className="text-ink-3 block max-w-[32ch] truncate text-xs"
                        title={r.error}
                      >
                        {r.error}
                      </span>
                    ) : null}
                  </td>
                  <td className="text-ink-2 py-2.5 pr-4 text-right tabular-nums">
                    {r.users_credited}
                  </td>
                  <td className="text-ink py-2.5 pr-4 text-right tabular-nums">
                    {formatUsd(Number(r.total_profit_usd))}
                  </td>
                  <td className="text-ink-2 py-2.5 pr-4 text-right tabular-nums">
                    {formatUsd(Number(r.total_referral_usd))}
                  </td>
                  <td className="text-ink-2 py-2.5 pr-4 text-right tabular-nums">
                    {r.cycles_completed}
                  </td>
                  <td className="text-ink-2 py-2.5 pr-4 text-right tabular-nums">
                    {r.exits_matured}
                  </td>
                  <td className="text-ink-3 py-2.5 text-xs">
                    {r.triggered_by.toLowerCase()} · x{Number(r.multiplier_used ?? 1).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-ink-3 mt-4 text-sm">No runs recorded yet.</p>
      )}
    </div>
  );
}

export default async function AdminOverviewPage({ searchParams }: PageProps<"/admin">) {
  const { profile } = await requireAdmin("/admin");
  const [o, runs] = await Promise.all([getOverview(), getRecentRuns(10)]);
  const sp = await searchParams;
  const requested = typeof sp.tab === "string" ? sp.tab : "";
  // Default to the first queue with work in it.
  const tab: QueueTab = (QUEUE_TABS as readonly string[]).includes(requested)
    ? (requested as QueueTab)
    : (QUEUE_TABS.find((t) => o.queues[t] > 0) ?? "deposits");
  const now = o.now;
  const totalWork = QUEUE_TABS.reduce((n, t) => n + o.queues[t], 0);

  return (
    <>
      <PageHead
        index="01"
        label="Command"
        title={
          totalWork
            ? `${totalWork} item${totalWork === 1 ? " needs" : "s need"} you.`
            : "All clear."
        }
        lede={`Signed in as ${profile.full_name || profile.email}. Liquidity, the daily run and every approval queue in one place.`}
      />

      <Figures o={o} />

      <section aria-labelledby="controls-title" className="mt-16 md:mt-24">
        <SectionHead
          index="A"
          id="controls-title"
          title="Daily profit controls"
          aside={
            o.settingsUpdatedBy ? (
              <span className="text-ink-3 hidden text-xs sm:block">
                Last changed by {o.settingsUpdatedBy}, {when.format(new Date(o.settingsUpdatedAt))}{" "}
                UTC
              </span>
            ) : undefined
          }
        />
        <div className="mt-6 grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-12">
          <PauseControl paused={o.profitsPaused} />
          <MultiplierControl key={o.multiplier} value={o.multiplier} />
        </div>
        <RunHistory o={o} runs={runs} />
      </section>

      <section aria-labelledby="queues-title" className="mt-16 md:mt-24">
        <SectionHead index="B" id="queues-title" title="Queues" />
        <nav
          aria-label="Queues"
          className="border-rule -mx-4 mt-4 overflow-x-auto border-b px-4 md:mx-0 md:px-0"
        >
          <ul className="flex min-w-max gap-6">
            {QUEUE_TABS.map((t) => {
              const active = t === tab;
              const count = o.queues[t];
              return (
                <li key={t}>
                  <Link
                    href={`/admin?tab=${t}`}
                    scroll={false}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "-mb-px flex min-h-11 items-center gap-2 border-b-2 text-sm transition-colors duration-150",
                      active
                        ? "border-ink text-ink font-medium"
                        : "text-ink-2 hover:text-ink border-transparent",
                    )}
                  >
                    {TAB_LABEL[t]}
                    <span
                      className={cn(
                        "min-w-5 px-1.5 py-0.5 text-center text-xs tabular-nums",
                        count ? "bg-ink text-paper" : "text-ink-3",
                      )}
                    >
                      {count}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div>
          <Queue tab={tab} now={now} o={o} />
        </div>
      </section>
    </>
  );
}
