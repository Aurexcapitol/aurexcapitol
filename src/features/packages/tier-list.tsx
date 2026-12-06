import Link from "next/link";
import { cn, formatUsd } from "@/lib/utils";
import { tierAction, type InvestorContext, type Tier } from "./data";

// Tier catalogue as ruled columns (same language as the landing comparison).
// The investor's current tier carries the heavy rule and a "Your tier" mark.

export function TierList({ tiers, ctx }: { tiers: Tier[]; ctx: InvestorContext }) {
  if (tiers.length === 0) {
    return (
      <p className="border-ink text-ink-2 border-t-2 pt-5 text-sm">
        No tiers are open right now. Check back soon or contact support.
      </p>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 xl:grid-cols-4">
      {tiers.map((t) => {
        const current = ctx.holding?.status !== "CLOSED" && ctx.holding?.packageId === t.id;
        const closed = t.visibility === "SOLD_OUT";
        const action = tierAction(t, ctx);
        return (
          <li
            key={t.id}
            className={cn(
              "flex flex-col border-t-2 pt-5",
              current ? "border-signal-mark" : "border-ink",
              closed && "border-rule-strong",
            )}
          >
            <div className="flex min-h-6 items-baseline justify-between gap-3">
              <h3 className={cn("text-lg font-medium", closed && "text-ink-2")}>{t.name}</h3>
              {current ? (
                <span className="text-ink flex items-center gap-1.5 text-xs font-medium">
                  <span aria-hidden className="bg-signal-mark size-2" />
                  Your tier
                </span>
              ) : closed ? (
                <span className="text-caution flex items-center gap-1.5 text-xs font-medium">
                  <span aria-hidden className="bg-caution size-2" />
                  Pool full
                </span>
              ) : t.badge ? (
                <span className="text-ink-3 text-xs">{t.badge}</span>
              ) : null}
            </div>

            <p className="mt-6 flex items-baseline gap-2">
              <span
                className={cn(
                  "text-[3rem] leading-none font-medium tracking-[-0.045em]",
                  closed ? "text-ink-3" : "text-ink",
                )}
              >
                {Number(t.targetPct.toFixed(3))}%
              </span>
              <span className="text-ink-3 text-xs leading-tight">
                variable target
                <br />
                per cycle
              </span>
            </p>

            <dl className="mt-6 text-sm">
              <Row label="Deposit" value={range(t)} />
              <Row label="Cycle" value={`${t.cycleDays} active days`} />
              <Row label="Capital exit" value={`${t.exitNoticeDays}-day notice`} />
              <Row label="Accepts" value={t.coins.join(" · ")} />
            </dl>

            {t.perks.length ? (
              <ul className="text-ink-2 mt-4 flex flex-col gap-1.5 text-sm">
                {t.perks.map((p) => (
                  <li key={p} className="flex gap-2">
                    <span aria-hidden className="text-ink-3">
                      —
                    </span>
                    {p}
                  </li>
                ))}
              </ul>
            ) : null}
            {t.isVip ? (
              <p className="text-ink-3 mt-3 text-xs">Requires identity verification.</p>
            ) : null}

            <div className="mt-auto pt-8">
              {action.kind === "disabled" ? (
                <span aria-disabled className="l-btn w-full">
                  {action.label}
                </span>
              ) : action.kind === "kyc" ? (
                <Link href="/dashboard/settings" className="l-btn l-btn--secondary w-full">
                  {action.label}
                </Link>
              ) : (
                <Link
                  href={`/dashboard/packages/${t.id}`}
                  className={cn(
                    "l-btn w-full",
                    action.kind === "start" || action.kind === "topup"
                      ? "l-btn--primary"
                      : "l-btn--secondary",
                  )}
                >
                  {action.label}
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-rule flex justify-between gap-4 border-b py-2.5">
      <dt className="text-ink-3">{label}</dt>
      <dd className="text-ink text-right">{value}</dd>
    </div>
  );
}

export function range(t: Tier) {
  return t.maxDeposit === null
    ? `${formatUsd(t.minDeposit)}+`
    : `${formatUsd(t.minDeposit)} – ${formatUsd(t.maxDeposit)}`;
}
