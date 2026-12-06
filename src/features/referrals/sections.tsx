import Link from "next/link";
import { estimatedUnlockAt } from "@/features/dashboard/cycle";
import { cn, formatDate, formatPct, formatUsd } from "@/lib/utils";
import type { EarningRow, Eligibility, ReferralData, Referee, RefereeStatus } from "./data";

// Referrals page in the same Swiss grid language as Overview and Wallet:
// figures on a heavy rule, sections headed by an index letter, tables that
// collapse to lists below md.

const shortDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const rowDate = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

function pendingNote(d: ReferralData): string {
  switch (d.eligibility) {
    case "EARNING": {
      const unlock =
        d.cycle &&
        estimatedUnlockAt({
          now: new Date(),
          cycleDays: d.cycle.cycleDays,
          activeDaysCompleted: d.cycle.activeDays,
          frozen: false,
        });
      return unlock
        ? `Moves to withdrawable around ${shortDate.format(unlock)}`
        : "Moves to withdrawable at your cycle end";
    }
    case "MARKET_PAUSED":
      return "Unlocks at your cycle end; the date moves while paused";
    case "EXIT_PENDING":
      return "No new commission while your exit is pending";
    case "NO_INVESTMENT":
      return "Credited only while you hold an active investment";
  }
}

export function ReferralFigures({ data }: { data: ReferralData }) {
  const investing = data.referees.filter((r) => r.status === "ACTIVE").length;
  const figures = [
    {
      label: "Pending referral",
      value: formatUsd(data.pending),
      note: pendingNote(data),
      lead: true,
    },
    {
      label: "Unlocked to withdrawable",
      value: formatUsd(data.unlockedToDate),
      note: `${formatUsd(data.lifetime)} earned in total`,
    },
    {
      label: "Direct referrals",
      value: String(data.referees.length),
      note: data.referees.length ? `${investing} with an active investment` : "No sign-ups yet",
    },
  ];
  const empty = data.referees.length === 0 && data.pending === 0 && data.lifetime === 0;

  return (
    <dl className="border-ink mt-12 grid grid-cols-1 border-t-2 sm:grid-cols-3 md:mt-16">
      {figures.map((f, n) => (
        <div
          key={f.label}
          className={cn(
            "border-rule border-b py-5 sm:border-b-0 sm:pb-0",
            n > 0 && "sm:border-l sm:pl-6",
          )}
        >
          <dt className="text-ink-3 text-xs">{f.label}</dt>
          <dd className="mt-3">
            <span
              className={cn(
                "block leading-none font-medium tracking-[-0.035em]",
                f.lead ? "text-[2.5rem] md:text-[3.25rem]" : "text-[1.75rem] md:text-[2.25rem]",
                empty ? "text-ink-3" : "text-ink",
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

const ELIGIBILITY: Record<Eligibility, { title: string; body: string; mark: string }> = {
  EARNING: {
    title: "You are earning commission",
    body: "Each 00:00 UTC run credits your share of every active referral's daily profit.",
    mark: "bg-signal-mark",
  },
  MARKET_PAUSED: {
    title: "Paused with trading",
    body: "No daily profit is credited while trading is paused, so no commission is either. It resumes with trading.",
    mark: "bg-caution",
  },
  EXIT_PENDING: {
    title: "Paused during your capital exit",
    body: "Commission is only credited on days you hold an active investment that is not exiting.",
    mark: "bg-caution",
  },
  NO_INVESTMENT: {
    title: "Not earning yet",
    body: "Commission is only credited on days you hold an active investment. Referrals you make now still count once you invest.",
    mark: "bg-rule-strong",
  },
};

export function EligibilityPanel({ data }: { data: ReferralData }) {
  const e = ELIGIBILITY[data.eligibility];
  return (
    <div>
      <div role="status" className="flex gap-3 py-4">
        <span aria-hidden className={cn("mt-1.5 size-2 shrink-0", e.mark)} />
        <div>
          <p className="text-ink text-sm font-medium">{e.title}</p>
          <p className="text-ink-2 mt-1 text-sm leading-relaxed">{e.body}</p>
        </div>
      </div>
      <dl className="text-sm">
        <Term label="Commission" value={`${formatPct(data.commissionPct)} of their daily profit`} />
        <Term label="Levels" value="Direct referrals only" />
        <Term label="Unlocks" value="At the end of your cycle" />
        <Term label="Credited on" value="Days you hold an active investment" />
      </dl>
      {data.eligibility === "NO_INVESTMENT" ? (
        <Link href="/dashboard/packages" className="l-btn l-btn--secondary mt-6 w-full">
          Choose a tier
        </Link>
      ) : null}
    </div>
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

const REFEREE_STATUS: Record<RefereeStatus, { label: string; mark: string }> = {
  ACTIVE: { label: "Investing", mark: "bg-signal-mark" },
  EXIT_PENDING: { label: "Exiting", mark: "bg-caution" },
  CLOSED: { label: "Exited", mark: "bg-rule-strong" },
  NONE: { label: "Not invested yet", mark: "bg-rule-strong" },
};

function RefStatus({ status }: { status: RefereeStatus }) {
  const s = REFEREE_STATUS[status];
  return (
    <span className="text-ink inline-flex items-center gap-2 text-sm whitespace-nowrap">
      <span aria-hidden className={cn("size-2 shrink-0", s.mark)} />
      {s.label}
    </span>
  );
}

export function RefereeList({ rows }: { rows: Referee[] }) {
  return (
    <section aria-labelledby="refs-title" className="mt-20 md:mt-28">
      <div className="border-ink flex items-baseline justify-between gap-4 border-t-2 pt-4">
        <h2 id="refs-title" className="text-base font-medium">
          Direct referrals
        </h2>
        <p className="text-ink-3 text-xs">Names are masked for privacy</p>
      </div>

      {rows.length === 0 ? (
        <p className="text-ink-3 border-rule border-b py-8 text-sm">
          No one has signed up with your link yet. When they do, they appear here with their
          investment status.
        </p>
      ) : (
        <>
          <table className="mt-2 hidden w-full text-sm md:table">
            <thead>
              <tr className="text-ink-3 border-rule border-b text-left text-xs">
                <th scope="col" className="py-3 font-normal">
                  Investor
                </th>
                <th scope="col" className="py-3 font-normal">
                  Joined
                </th>
                <th scope="col" className="py-3 font-normal">
                  Status
                </th>
                <th scope="col" className="py-3 text-right font-normal">
                  Earned from them
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-rule border-b">
                  <td className="text-ink py-3.5 font-medium">{r.name}</td>
                  <td className="text-ink-3 py-3.5 whitespace-nowrap">{formatDate(r.joinedAt)}</td>
                  <td className="py-3.5">
                    <RefStatus status={r.status} />
                  </td>
                  <td
                    className={cn(
                      "py-3.5 text-right whitespace-nowrap",
                      r.earned > 0 ? "text-ink font-medium" : "text-ink-3",
                    )}
                  >
                    {formatUsd(r.earned)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="md:hidden">
            {rows.map((r) => (
              <li key={r.key} className="border-rule border-b py-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-ink text-sm font-medium">{r.name}</p>
                    <p className="text-ink-3 mt-1 text-xs">Joined {formatDate(r.joinedAt)}</p>
                  </div>
                  <p
                    className={cn(
                      "shrink-0 text-sm",
                      r.earned > 0 ? "text-ink font-medium" : "text-ink-3",
                    )}
                  >
                    {formatUsd(r.earned)}
                  </p>
                </div>
                <div className="mt-2">
                  <RefStatus status={r.status} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function entryLabel(r: EarningRow) {
  if (r.kind === "COMMISSION")
    return r.refereeName ? `Commission · ${r.refereeName}` : "Commission";
  if (r.kind === "UNLOCKED") return "Unlocked to withdrawable";
  return "Balance adjustment";
}

export function EarningsLog({ rows }: { rows: EarningRow[] }) {
  return (
    <section aria-labelledby="earn-title" className="mt-16 md:mt-24">
      <div className="border-ink flex items-baseline justify-between gap-4 border-t-2 pt-4">
        <h2 id="earn-title" className="text-base font-medium">
          Earnings log
        </h2>
        <p className="text-ink-3 text-xs">Pending referral balance · times in UTC</p>
      </div>

      {rows.length === 0 ? (
        <p className="text-ink-3 border-rule border-b py-8 text-sm">
          No commission yet. Each daily credit appears here, then moves to withdrawable at the end
          of your cycle.
        </p>
      ) : (
        <>
          <table className="mt-2 hidden w-full text-sm md:table">
            <thead>
              <tr className="text-ink-3 border-rule border-b text-left text-xs">
                <th scope="col" className="py-3 font-normal">
                  Date
                </th>
                <th scope="col" className="py-3 font-normal">
                  Entry
                </th>
                <th scope="col" className="py-3 text-right font-normal">
                  Amount
                </th>
                <th scope="col" className="py-3 text-right font-normal">
                  Pending after
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-rule border-b">
                  <td className="text-ink-3 py-3.5 whitespace-nowrap">
                    {rowDate.format(new Date(r.createdAt))}
                  </td>
                  <td className="text-ink py-3.5">{entryLabel(r)}</td>
                  <Amount row={r} className="py-3.5 text-right" />
                  <td className="text-ink-3 py-3.5 text-right whitespace-nowrap">
                    {r.balanceAfter === null ? "—" : formatUsd(r.balanceAfter)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="md:hidden">
            {rows.map((r) => (
              <li
                key={r.id}
                className="border-rule flex items-start justify-between gap-4 border-b py-4"
              >
                <div>
                  <p className="text-ink text-sm">{entryLabel(r)}</p>
                  <p className="text-ink-3 mt-1 text-xs">{rowDate.format(new Date(r.createdAt))}</p>
                </div>
                <Amount row={r} as="p" className="shrink-0 text-sm" />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Amount({
  row,
  className,
  as: Tag = "td",
}: {
  row: EarningRow;
  className?: string;
  as?: "td" | "p";
}) {
  return (
    <Tag
      className={cn(
        "font-medium whitespace-nowrap",
        row.kind === "COMMISSION" && row.credit ? "text-signal" : "text-ink",
        className,
      )}
    >
      <span className="sr-only">{row.credit ? "Credit" : "Debit"} </span>
      {row.credit ? "+" : "−"} {formatUsd(row.amount)}
    </Tag>
  );
}
