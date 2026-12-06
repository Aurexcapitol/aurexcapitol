import { hoursUntil, nextAccrualAt } from "./cycle";
import type { TradingStatus } from "./overview";

/**
 * Global trading status (spec 2.2). A square mark plus words carries the
 * state, never colour alone: emerald for active trading, amber for a pause.
 */
export function StatusBanner({ status }: { status: TradingStatus }) {
  const now = new Date();
  const hours = hoursUntil(now, nextAccrualAt(now));
  const multiplier = `${status.multiplier.toFixed(status.multiplier % 1 === 0 ? 1 : 2)}x`;

  return (
    <div
      role="status"
      className={
        status.paused
          ? "border-rule border-b bg-[color-mix(in_srgb,var(--l-caution)_10%,transparent)]"
          : "border-rule border-b"
      }
    >
      <div className="mx-auto flex min-h-10 max-w-[1248px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-2 text-xs md:px-8">
        {status.paused ? (
          <p className="text-ink flex items-center gap-2 font-medium">
            <span aria-hidden className="bg-caution size-2 shrink-0" />
            Market pause active. Cycle timers are frozen and no profit accrues today.
          </p>
        ) : (
          <p className="text-ink flex items-center gap-2 font-medium">
            <span aria-hidden className="bg-signal-mark size-2 shrink-0" />
            Active trading · {multiplier} {status.multiplier === 1 ? "baseline" : "rate"}
          </p>
        )}
        <p className="text-ink-3">
          {status.paused
            ? "Accrual resumes when trading resumes"
            : `Next accrual 00:00 UTC · in ${hours} h`}
        </p>
      </div>
    </div>
  );
}
