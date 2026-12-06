import Link from "next/link";
import { cn, formatDate, formatUsd } from "@/lib/utils";
import { dailyTarget, estimatedUnlockAt } from "./cycle";
import { BUCKET_LABEL, EVENT_LABEL } from "./ledger-labels";
import type { ActivityRow, OverviewInvestment, PendingDeposit, TradingStatus } from "./overview";

// Investor overview in the Swiss grid language: figures set large on hairline
// rules, emerald only on the live accruing figure and the completed days.

const longDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const rowDate = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export function OverviewHeader({
  firstName,
  investment,
  returning,
}: {
  firstName: string | null;
  investment: OverviewInvestment | null;
  /** False for a brand-new account with no ledger history. */
  returning: boolean;
}) {
  const live = investment && investment.status !== "CLOSED";
  return (
    <header className="grid grid-cols-4 gap-x-4 md:grid-cols-12 md:gap-x-6">
      <p className="text-ink-3 t-index col-span-4 md:col-span-3 md:pt-3">
        <span className="text-ink">01</span>
        <span className="ml-3">Overview</span>
      </p>
      <div className="col-span-4 mt-4 md:col-span-9 md:mt-0">
        <h1 className="t-section">{`Welcome${returning ? " back" : ""}${firstName ? `, ${firstName}` : ""}.`}</h1>
        <p className="text-ink-2 mt-3 max-w-[56ch] text-base leading-relaxed">
          {live
            ? `Cycle ${investment.cycleNumber} on ${investment.packageName}: ${trimPct(investment.targetPct)} variable target over ${investment.cycleDays} active trading days.`
            : "Your capital, the current cycle and every ledger entry, in one place."}
        </p>
      </div>
    </header>
  );
}

export function KpiRow({ investment }: { investment: OverviewInvestment | null }) {
  const i = investment;
  const empty = !i;
  const kpis = [
    {
      label: "Active locked principal",
      value: i?.principal ?? 0,
      note: i?.status === "EXIT_PENDING" ? "Exit pending, unlocking" : "Rolls into each new cycle",
    },
    {
      label: "Current cycle accrued",
      value: i?.accrued ?? 0,
      note: i ? `Unlocks after day ${i.cycleDays}` : "Accrues daily at 00:00 UTC",
      live: true,
    },
    {
      label: "Unlocked withdrawable",
      value: i?.withdrawable ?? 0,
      note: "Available to withdraw",
    },
    {
      label: "Pending referral",
      value: i?.pendingReferral ?? 0,
      note: "Moves to withdrawable at cycle end",
    },
  ];

  return (
    <dl className="border-ink mt-12 grid grid-cols-2 border-t-2 md:mt-16 md:grid-cols-4">
      {kpis.map((k, n) => (
        <div
          key={k.label}
          className={cn(
            "border-rule border-b py-5 md:border-b-0 md:pt-5 md:pb-0",
            n % 2 === 1 && "border-l pl-4",
            "md:px-6 md:first:pl-0",
            n > 0 && "md:border-l",
          )}
        >
          <dt className="text-ink-3 text-xs">{k.label}</dt>
          <dd className="mt-3">
            <span
              className={cn(
                "block text-[1.625rem] leading-none font-medium tracking-[-0.035em] md:text-[2.25rem]",
                empty ? "text-ink-3" : k.live && k.value > 0 ? "text-signal" : "text-ink",
              )}
            >
              {formatUsd(k.value)}
            </span>
            <span className="text-ink-3 mt-2 block text-xs leading-snug">{k.note}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function CycleSection({
  investment: i,
  status,
}: {
  investment: OverviewInvestment;
  status: TradingStatus;
}) {
  const exiting = i.status === "EXIT_PENDING";
  const frozen = status.paused || exiting;
  const unlock = estimatedUnlockAt({
    now: new Date(),
    cycleDays: i.cycleDays,
    activeDaysCompleted: i.activeDays,
    frozen,
  });
  const daily = dailyTarget(i.principal, i.targetPct, i.cycleDays, status.multiplier);
  const remaining = Math.max(i.cycleDays - i.activeDays, 0);

  return (
    <section
      aria-labelledby="cycle-title"
      className="mt-16 grid grid-cols-4 gap-x-4 md:mt-24 md:grid-cols-12 md:gap-x-6"
    >
      <div className="col-span-4 md:col-span-7">
        <div className="border-ink flex items-baseline justify-between gap-4 border-t-2 pt-4">
          <h2 id="cycle-title" className="text-base font-medium">
            Cycle {i.cycleNumber} progress
          </h2>
          <p className="text-ink text-sm font-medium">
            Day {i.activeDays}
            <span className="text-ink-3 font-normal"> / {i.cycleDays} active days</span>
          </p>
        </div>

        <div
          className="day-cells mt-6"
          style={{ gridTemplateColumns: `repeat(${i.cycleDays}, minmax(0, 1fr))` }}
          role="img"
          aria-label={`${i.activeDays} of ${i.cycleDays} active trading days completed`}
        >
          {Array.from({ length: i.cycleDays }, (_, d) => (
            <span key={d} data-on={d < i.activeDays ? "" : undefined} />
          ))}
        </div>

        <div className="mt-8 grid grid-cols-2 gap-x-6">
          <div>
            <p className="text-ink-3 text-xs">{frozen ? "Cycle timer" : "Estimated unlock"}</p>
            <p className="mt-2 text-xl font-medium tracking-[-0.02em]">
              {exiting ? "Stopped" : unlock ? longDate.format(unlock) : "Frozen"}
            </p>
          </div>
          <div>
            <p className="text-ink-3 text-xs">Active days remaining</p>
            <p className="mt-2 text-xl font-medium tracking-[-0.02em]">{remaining}</p>
          </div>
        </div>
        <p className="text-ink-3 mt-4 max-w-[60ch] text-xs leading-relaxed">
          {exiting
            ? "Accrual stopped when you requested a capital exit."
            : frozen
              ? "Paused days earn nothing and do not count toward the cycle. The timer resumes with trading."
              : "Assumes trading is not paused. Paused days do not count, so this date moves if the desk pauses."}
        </p>
      </div>

      <div className="col-span-4 mt-12 md:col-span-4 md:col-start-9 md:mt-0">
        <div className="border-ink border-t-2 pt-4">
          <h2 className="text-base font-medium">Your terms</h2>
        </div>
        <dl className="mt-2 text-sm">
          <Term label="Tier" value={i.packageName} />
          <Term label="Variable target" value={`${trimPct(i.targetPct)} per cycle`} />
          <Term
            label={`Daily target at ${status.multiplier}x`}
            value={frozen ? "Paused" : formatUsd(daily)}
          />
          <Term label="Capital-exit notice" value={`${i.exitNoticeDays} days`} />
          <Term label="Active since" value={formatDate(i.activatedAt)} />
        </dl>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Link href="/dashboard/packages" className="l-btn l-btn--secondary px-3">
            Top up
          </Link>
          <Link href="/dashboard/withdrawals" className="l-btn l-btn--primary px-3">
            Withdraw
          </Link>
        </div>
      </div>
    </section>
  );
}

function Term({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-rule flex items-baseline justify-between gap-4 border-b py-3">
      <dt className="text-ink-3">{label}</dt>
      <dd className="text-ink text-right font-medium">{value}</dd>
    </div>
  );
}

/** Amber notices for states the investor is waiting on. */
export function Notices({
  investment,
  pendingDeposit,
}: {
  investment: OverviewInvestment | null;
  pendingDeposit: PendingDeposit | null;
}) {
  const items: { title: string; body: string }[] = [];
  if (investment?.status === "EXIT_PENDING" && investment.exitUnlocksAt) {
    items.push({
      title: "Capital exit in progress",
      body: `Requested ${formatDate(investment.exitRequestedAt ?? investment.exitUnlocksAt)}. Your principal is released on ${formatDate(investment.exitUnlocksAt)}, then paid to your payout wallet.`,
    });
  }
  if (pendingDeposit) {
    items.push({
      title: pendingDeposit.topUp ? "Top-up under review" : "Deposit under review",
      body: `${formatUsd(pendingDeposit.usd)} in ${pendingDeposit.coin} for ${pendingDeposit.packageName}, submitted ${formatDate(pendingDeposit.createdAt)}. ${pendingDeposit.topUp ? "It is added to your principal once approved." : "Your first cycle starts the day after it is approved."}`,
    });
  }
  if (items.length === 0) return null;

  return (
    <div className="mt-10 flex flex-col gap-3">
      {items.map((n) => (
        <div
          key={n.title}
          role="status"
          className="border-rule flex gap-3 border border-l-2 border-l-[var(--l-caution)] px-4 py-3"
        >
          <div>
            <p className="text-ink text-sm font-medium">{n.title}</p>
            <p className="text-ink-2 mt-1 text-sm leading-relaxed">{n.body}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function NoInvestment({ hasPending }: { hasPending: boolean }) {
  return (
    <section className="mt-16 grid grid-cols-4 gap-x-4 md:mt-24 md:grid-cols-12 md:gap-x-6">
      <div className="border-ink col-span-4 border-t-2 pt-4 md:col-span-7">
        <h2 className="text-base font-medium">No active cycle yet</h2>
        <p className="text-ink-2 mt-3 max-w-[52ch] text-sm leading-relaxed">
          {hasPending
            ? "We are verifying your deposit on-chain. Once it is approved your principal is locked and profit starts accruing from the next 00:00 UTC run."
            : "Choose a tier and send a USDT or USDC deposit. Once it is verified and approved, your principal is locked and profit accrues every active trading day."}
        </p>
        {!hasPending ? (
          <Link href="/dashboard/packages" className="l-btn l-btn--primary mt-6">
            Choose a tier
          </Link>
        ) : null}
      </div>
      <div className="col-span-4 mt-12 md:col-span-4 md:col-start-9 md:mt-0">
        <h2 className="border-ink border-t-2 pt-4 text-base font-medium">How a cycle works</h2>
        <ol className="mt-2">
          {[
            ["Day 0", "Deposit approved, principal locked"],
            ["Days 1 → N", "Profit credited at 00:00 UTC"],
            ["Day N", "Profit unlocks to withdrawable"],
          ].map(([day, text]) => (
            <li key={day} className="border-rule flex gap-4 border-b py-3 text-sm">
              <span className="text-ink-3 w-24 shrink-0">{day}</span>
              <span className="text-ink">{text}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function RecentActivity({ rows }: { rows: ActivityRow[] }) {
  return (
    <section aria-labelledby="activity-title" className="mt-16 md:mt-24">
      <div className="border-ink flex items-baseline justify-between gap-4 border-t-2 pt-4">
        <h2 id="activity-title" className="text-base font-medium">
          Recent activity
        </h2>
        <p className="text-ink-3 text-xs">Ledger entries · times in UTC</p>
      </div>

      {rows.length === 0 ? (
        <p className="text-ink-3 border-rule border-b py-8 text-sm">
          No ledger entries yet. Deposits, daily profit and withdrawals will appear here.
        </p>
      ) : (
        <>
          {/* Desktop table */}
          <table className="mt-2 hidden w-full text-sm md:table">
            <thead>
              <tr className="text-ink-3 border-rule border-b text-left text-xs">
                <th scope="col" className="py-3 font-normal">
                  Date
                </th>
                <th scope="col" className="py-3 font-normal">
                  Entry
                </th>
                <th scope="col" className="py-3 font-normal">
                  Balance
                </th>
                <th scope="col" className="py-3 text-right font-normal">
                  Amount
                </th>
                <th scope="col" className="py-3 text-right font-normal">
                  Balance after
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-rule border-b">
                  <td className="text-ink-3 py-3.5 whitespace-nowrap">
                    {rowDate.format(new Date(r.createdAt))}
                  </td>
                  <td className="text-ink py-3.5">{EVENT_LABEL[r.event]}</td>
                  <td className="text-ink-2 py-3.5">{BUCKET_LABEL[r.bucket]}</td>
                  <td className="text-ink py-3.5 text-right font-medium whitespace-nowrap">
                    {r.credit ? "+" : "−"}
                    {formatUsd(r.amount)}
                  </td>
                  <td className="text-ink-2 py-3.5 text-right whitespace-nowrap">
                    {r.balanceAfter === null ? "—" : formatUsd(r.balanceAfter)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Mobile rows */}
          <ul className="md:hidden">
            {rows.map((r) => (
              <li
                key={r.id}
                className="border-rule flex items-start justify-between gap-4 border-b py-3.5"
              >
                <div className="min-w-0">
                  <p className="text-ink text-sm">{EVENT_LABEL[r.event]}</p>
                  <p className="text-ink-3 mt-1 text-xs">
                    {rowDate.format(new Date(r.createdAt))} · {BUCKET_LABEL[r.bucket]}
                  </p>
                </div>
                <p className="text-ink shrink-0 text-sm font-medium">
                  {r.credit ? "+" : "−"}
                  {formatUsd(r.amount)}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function trimPct(n: number) {
  return `${Number(n.toFixed(3))}%`;
}
