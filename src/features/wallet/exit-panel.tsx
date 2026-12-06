"use client";

import { X } from "lucide-react";
import { useActionState, useRef } from "react";
import { FormMessage, SubmitButton } from "@/features/auth/components/form-parts";
import { formatUsd } from "@/lib/utils";
import { cancelCapitalExit, requestCapitalExit, type WalletActionState } from "./actions";
import type { WalletInvestment, WithdrawalRow } from "./data";

const DAY = 86_400_000;
const when = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const whenTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/**
 * Capital exit (spec 3.4): full exit only. Accrual stops at once, principal
 * plus unlocked cycle profit is released after the tier's notice period, and
 * the request can be cancelled for 24 hours.
 */
export function ExitPanel({
  investment,
  exitPayout,
  blockedByDeposit,
  now,
}: {
  investment: WalletInvestment | null;
  exitPayout: WithdrawalRow | null;
  blockedByDeposit: boolean;
  /** Server render time (ms), so countdowns match the server's view. */
  now: number;
}) {
  if (!investment || investment.status === "CLOSED") {
    return (
      <div>
        {exitPayout ? (
          <>
            <p className="text-ink text-sm">
              Your capital exit has matured. {formatUsd(exitPayout.net)} is{" "}
              {exitPayout.status === "PAID" ? "paid" : "being paid"} to your payout wallet.
            </p>
            <p className="text-ink-3 mt-2 text-xs">See the withdrawal history below for status.</p>
          </>
        ) : (
          <p className="text-ink-2 text-sm leading-relaxed">
            You have no locked principal. Capital exit becomes available once a deposit is approved.
          </p>
        )}
      </div>
    );
  }

  if (investment.status === "EXIT_PENDING" && investment.exitUnlocksAt) {
    return <PendingExit investment={investment} now={now} />;
  }

  return <RequestExit investment={investment} blockedByDeposit={blockedByDeposit} now={now} />;
}

function RequestExit({
  investment: i,
  blockedByDeposit,
  now,
}: {
  investment: WalletInvestment;
  blockedByDeposit: boolean;
  now: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action] = useActionState<WalletActionState, FormData>(requestCapitalExit, {});
  const unlock = new Date(now + i.exitNoticeDays * DAY);

  return (
    <div>
      <dl className="text-sm">
        <Row label="Principal released" value={formatUsd(i.principal)} />
        <Row label="Notice period" value={`${i.exitNoticeDays} days`} />
        <Row label="If requested now" value={when.format(unlock)} />
      </dl>
      <ul className="text-ink-2 mt-5 flex flex-col gap-2 text-sm leading-relaxed">
        <li className="flex gap-2">
          <span aria-hidden className="text-ink-3">
            —
          </span>
          Full exit only: all principal leaves together.
        </li>
        <li className="flex gap-2">
          <span aria-hidden className="text-ink-3">
            —
          </span>
          Accrual stops immediately. This cycle&apos;s accrued {formatUsd(i.accrued)} is paid out
          with your principal.
        </li>
        <li className="flex gap-2">
          <span aria-hidden className="text-ink-3">
            —
          </span>
          You can cancel within 24 hours of requesting.
        </li>
      </ul>

      {blockedByDeposit ? (
        <p className="border-rule text-ink-2 mt-6 border border-l-2 border-l-[var(--l-caution)] px-4 py-3 text-sm">
          A deposit is under review. You can request an exit once it&apos;s approved or rejected.
        </p>
      ) : (
        <button
          type="button"
          onClick={() => dialog.current?.showModal()}
          className="l-btn l-btn--secondary mt-6 w-full"
        >
          Request capital exit
        </button>
      )}
      {state.ok ? null : state.message ? (
        <div className="mt-4">
          <FormMessage message={state.message} ok={false} />
        </div>
      ) : null}

      <dialog
        ref={dialog}
        aria-labelledby="exit-confirm-title"
        className="exit-dialog"
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      >
        <form action={action} className="flex flex-col gap-5 p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id="exit-confirm-title" className="text-ink text-xl font-medium tracking-[-0.02em]">
              Exit {formatUsd(i.principal)} from {i.packageName}?
            </h2>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="text-ink-2 hover:text-ink -mt-1 -mr-2 flex size-10 shrink-0 items-center justify-center"
              aria-label="Close"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <p className="text-ink-2 text-sm leading-relaxed">
            Your principal unlocks on{" "}
            <span className="text-ink font-medium">{when.format(unlock)}</span> and is paid to your
            payout wallet. From the moment you confirm, no further profit accrues.
          </p>
          <label className="text-ink flex items-start gap-3 text-sm leading-relaxed">
            <input
              type="checkbox"
              name="confirm"
              required
              className="mt-0.5 size-5 shrink-0 accent-[var(--l-ink)]"
            />
            I understand accrual stops now and this exit can only be cancelled in the next 24 hours.
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="l-btn l-btn--secondary"
            >
              Keep investing
            </button>
            <SubmitButton pendingLabel="Requesting…">Confirm exit</SubmitButton>
          </div>
        </form>
      </dialog>
    </div>
  );
}

function PendingExit({ investment: i, now }: { investment: WalletInvestment; now: number }) {
  const [state, action] = useActionState<WalletActionState, FormData>(cancelCapitalExit, {});
  const requested = new Date(i.exitRequestedAt ?? now).getTime();
  const unlocks = new Date(i.exitUnlocksAt!).getTime();
  const total = Math.max(i.exitNoticeDays, 1);
  const elapsed = Math.min(Math.max(Math.floor((now - requested) / DAY), 0), total);
  const daysLeft = Math.max(Math.ceil((unlocks - now) / DAY), 0);
  const cancelUntil = requested + DAY;
  const canCancel = now < cancelUntil;

  return (
    <div>
      <p className="text-ink flex items-center gap-2 text-sm font-medium">
        <span aria-hidden className="bg-caution size-2" />
        Exit in progress · accrual stopped
      </p>
      <p className="mt-5 flex items-baseline gap-3">
        <span className="text-[3rem] leading-none font-medium tracking-[-0.045em]">{daysLeft}</span>
        <span className="text-ink-2 text-sm">
          {daysLeft === 1 ? "day" : "days"} until {formatUsd(i.principal)} unlocks
        </span>
      </p>
      <div
        className="day-cells mt-5"
        style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
        role="img"
        aria-label={`${elapsed} of ${total} notice days elapsed`}
      >
        {Array.from({ length: total }, (_, d) => (
          <span key={d} data-on={d < elapsed ? "" : undefined} />
        ))}
      </div>
      <dl className="mt-5 text-sm">
        <Row label="Requested" value={`${whenTime.format(new Date(requested))} UTC`} />
        <Row label="Unlocks" value={when.format(new Date(unlocks))} />
        <Row label="Paid to" value="Your payout wallet, within 24–48 h" />
      </dl>

      <form action={action} className="mt-6 flex flex-col gap-3">
        <FormMessage message={state.message} ok={state.ok} />
        {canCancel ? (
          <>
            <SubmitButton pendingLabel="Cancelling…">Cancel exit and keep investing</SubmitButton>
            <p className="text-ink-3 text-xs">
              Cancellation available until {whenTime.format(new Date(cancelUntil))} UTC.
            </p>
          </>
        ) : (
          <p className="text-ink-3 text-xs">
            The 24-hour cancellation window has closed. Your principal is released on the unlock
            date.
          </p>
        )}
      </form>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-rule flex justify-between gap-4 border-b py-2.5">
      <dt className="text-ink-3 shrink-0">{label}</dt>
      <dd className="text-ink text-right">{value}</dd>
    </div>
  );
}
