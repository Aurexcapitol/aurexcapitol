"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Field, Input } from "@/components/ui/field";
import { FormMessage, SubmitButton } from "@/features/auth/components/form-parts";
import { cn, formatUsd, shortHash } from "@/lib/utils";
import { requestWithdrawal, type WalletActionState } from "./actions";
import type { Check as CheckItem, PayoutWallet } from "./data";

/**
 * Withdrawal request: eligibility checklist, amount with live fee/net
 * breakdown, and the whitelisted payout wallet (the only destination).
 */
export function WithdrawPanel({
  checks,
  withdrawable,
  minWithdrawal,
  wallet,
}: {
  checks: CheckItem[];
  withdrawable: number;
  minWithdrawal: number;
  wallet: PayoutWallet | null;
}) {
  const [state, action] = useActionState<WalletActionState, FormData>(requestWithdrawal, {});
  const [amount, setAmount] = useState("");
  const eligible = checks.every((c) => c.ok) && wallet?.fee !== null;
  const fee = wallet?.fee ?? 0;
  const gross = Number(amount);
  const valid = amount !== "" && Number.isFinite(gross) && gross > 0;
  const net = valid ? Math.max(gross - fee, 0) : null;
  const tooLow = valid && gross < minWithdrawal;
  const tooHigh = valid && gross > withdrawable;

  return (
    <div>
      <ul aria-label="Withdrawal requirements" className="text-sm">
        {checks.map((c) => (
          <li key={c.label} className="border-rule flex items-start gap-3 border-b py-3">
            <span
              aria-hidden
              className={cn(
                "mt-0.5 flex size-4 shrink-0 items-center justify-center border",
                c.ok ? "border-signal-mark bg-signal-mark text-white" : "border-rule-strong",
              )}
            >
              {c.ok ? (
                <Check className="size-3" strokeWidth={3} />
              ) : (
                <X className="text-ink-3 size-3" strokeWidth={2.5} />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className={c.ok ? "text-ink" : "text-ink font-medium"}>
                {c.label}
                <span className="sr-only">{c.ok ? " (met)" : " (not met)"}</span>
              </p>
              <p className="text-ink-3 mt-0.5 text-xs">{c.detail}</p>
            </div>
            {!c.ok && c.href ? (
              <Link
                href={c.href}
                className="text-ink shrink-0 text-xs font-medium underline underline-offset-4"
              >
                {c.cta}
              </Link>
            ) : null}
          </li>
        ))}
      </ul>

      <form action={action} className="mt-8 flex flex-col gap-5" noValidate>
        <FormMessage message={state.message} ok={state.ok} />
        <Field
          id="amount"
          label={
            <span className="flex items-baseline justify-between gap-4">
              Amount to withdraw
              <span className="text-ink-3 text-xs font-normal">
                Available {formatUsd(withdrawable)}
              </span>
            </span>
          }
          error={
            tooHigh
              ? "That's more than your withdrawable balance."
              : tooLow
                ? `The minimum is ${formatUsd(minWithdrawal)}.`
                : undefined
          }
        >
          <div className="flex">
            <Input
              id="amount"
              name="amount"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              disabled={!eligible}
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
              aria-invalid={tooHigh || tooLow}
              className="text-base"
            />
            <button
              type="button"
              disabled={!eligible || withdrawable <= 0}
              onClick={() => setAmount(withdrawable.toFixed(2))}
              className="text-ink ml-2 min-h-11 shrink-0 rounded-full border border-(--a-tint-border) bg-(--a-tint) px-4 text-sm font-semibold transition-colors duration-150 hover:border-[#7c3aed] hover:text-(--a-accent) disabled:opacity-50"
            >
              Max
            </button>
          </div>
        </Field>

        <dl className="text-sm">
          <Line label="Withdrawal" value={valid ? formatUsd(gross) : "—"} />
          <Line
            label={`Network fee${wallet ? ` (${wallet.network})` : ""}`}
            value={!wallet ? "—" : wallet.fee === null ? "Network paused" : `− ${formatUsd(fee)}`}
          />
          <Line label="You receive" value={net !== null ? formatUsd(net) : "—"} strong />
          <Line
            label="Sent to"
            value={
              wallet ? `${wallet.coin} · ${shortHash(wallet.address, 8, 6)}` : "No payout wallet"
            }
          />
        </dl>

        {eligible ? (
          <SubmitButton pendingLabel="Requesting…">Request withdrawal</SubmitButton>
        ) : (
          <span aria-disabled className="l-btn l-btn--lg w-full">
            Complete the checklist to withdraw
          </span>
        )}
        <p className="text-ink-3 text-xs leading-relaxed">
          Payouts go only to your whitelisted wallet and are sent within 24–48 hours. To change the
          wallet, use{" "}
          <Link href="/dashboard/settings" className="underline underline-offset-4">
            Settings
          </Link>
          ; withdrawals pause for 24 hours after a change.
        </p>
      </form>
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={cn(
        "flex justify-between gap-4 border-b py-2.5",
        strong ? "border-ink" : "border-rule",
      )}
    >
      <dt className={strong ? "text-ink font-medium" : "text-ink-3"}>{label}</dt>
      <dd className={cn("text-right", strong ? "text-ink text-base font-medium" : "text-ink")}>
        {value}
      </dd>
    </div>
  );
}
