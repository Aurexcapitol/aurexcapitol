"use client";

import { useId, useState } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { cn, formatUsd } from "@/lib/utils";
import { adjustBalance, setPackageAccess } from "./actions";
import { Spinner, useAdminAction } from "./controls";

type Bucket = "PRINCIPAL" | "ACCRUED_PROFIT" | "WITHDRAWABLE" | "PENDING_REFERRAL";

const BUCKET_LABEL: Record<Bucket, string> = {
  WITHDRAWABLE: "Withdrawable",
  ACCRUED_PROFIT: "Cycle profit (accrued)",
  PENDING_REFERRAL: "Pending referral",
  PRINCIPAL: "Principal",
};

/** Reason-required manual adjustment (spec 3.12). */
export function AdjustBalance({
  userId,
  investor,
  balances,
}: {
  userId: string;
  investor: string;
  balances: Record<Bucket, number>;
}) {
  const [open, setOpen] = useState(false);
  const [bucket, setBucket] = useState<Bucket>("WITHDRAWABLE");
  const [direction, setDirection] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const { pending, run } = useAdminAction();
  const base = useId();

  const value = Number(amount);
  const valid = Number.isFinite(value) && value > 0;
  const current = balances[bucket];
  const next = valid ? (direction === "CREDIT" ? current + value : current - value) : current;
  const negative = next < 0;
  const ready = valid && !negative && reason.trim().length >= 5;

  function reset() {
    setAmount("");
    setReason("");
    setDirection("CREDIT");
    setBucket("WITHDRAWABLE");
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="l-btn l-btn--secondary">
        Adjust a balance…
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Adjust a balance"
        description={`${investor}. Writes one ledger entry with your name and reason. It cannot be edited or deleted afterwards.`}
        footer={
          <>
            <button type="button" onClick={() => setOpen(false)} className="l-btn l-btn--quiet">
              Cancel
            </button>
            <button
              type="button"
              disabled={!ready || pending}
              aria-busy={pending}
              onClick={() =>
                run(
                  () => adjustBalance({ userId, bucket, direction, amount, reason }),
                  () => {
                    setOpen(false);
                    reset();
                  },
                )
              }
              className="l-btn l-btn--primary disabled:opacity-50"
            >
              {pending ? <Spinner /> : null}
              {direction === "CREDIT" ? "Credit" : "Debit"} {valid ? formatUsd(value) : ""}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field id={`${base}-bucket`} label="Balance">
            <Select
              id={`${base}-bucket`}
              value={bucket}
              onChange={(e) => setBucket(e.target.value as Bucket)}
            >
              {(Object.keys(BUCKET_LABEL) as Bucket[]).map((b) => (
                <option key={b} value={b}>
                  {BUCKET_LABEL[b]} · {formatUsd(balances[b])}
                </option>
              ))}
            </Select>
          </Field>

          <fieldset>
            <legend className="text-ink mb-1.5 text-sm font-medium">Direction</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["CREDIT", "DEBIT"] as const).map((d) => (
                <label
                  key={d}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center justify-center border text-sm",
                    direction === d
                      ? "border-ink text-ink font-medium"
                      : "border-rule text-ink-2 hover:border-rule-strong",
                  )}
                >
                  <input
                    type="radio"
                    name={`${base}-dir`}
                    value={d}
                    checked={direction === d}
                    onChange={() => setDirection(d)}
                    className="sr-only"
                  />
                  {d === "CREDIT" ? "Credit (add)" : "Debit (remove)"}
                </label>
              ))}
            </div>
          </fieldset>

          <Field
            id={`${base}-amount`}
            label="Amount (USD)"
            error={negative ? `More than the ${formatUsd(current)} available` : undefined}
            hint={
              valid
                ? `${BUCKET_LABEL[bucket]}: ${formatUsd(current)} → ${formatUsd(next)}`
                : undefined
            }
          >
            <Input
              id={`${base}-amount`}
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-invalid={negative}
            />
          </Field>

          <Field
            id={`${base}-reason`}
            label="Reason"
            hint="Required, at least 5 characters. Shown in the ledger and the audit log."
          >
            <Textarea
              id={`${base}-reason`}
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="min-h-20"
            />
          </Field>
        </div>
      </Modal>
    </>
  );
}

/** Grant or remove access to HIDDEN_INVITE tiers. */
export function TierAccess({
  userId,
  tiers,
}: {
  userId: string;
  tiers: { id: string; name: string; granted: boolean }[];
}) {
  const { pending, run } = useAdminAction();
  if (!tiers.length) {
    return <p className="text-ink-3 text-sm">No invite-only tiers exist.</p>;
  }
  return (
    <ul className="flex flex-col">
      {tiers.map((t) => (
        <li
          key={t.id}
          className="border-rule flex items-center justify-between gap-4 border-b py-3"
        >
          <span className="text-ink text-sm">
            {t.name}
            <span className="text-ink-3 block text-xs">
              {t.granted ? "Can see and fund this tier" : "Hidden from this investor"}
            </span>
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => setPackageAccess(userId, t.id, !t.granted))}
            className={cn(
              "l-btn shrink-0 disabled:opacity-50",
              t.granted ? "l-btn--quiet" : "l-btn--secondary",
            )}
          >
            {t.granted ? "Remove access" : "Grant access"}
          </button>
        </li>
      ))}
    </ul>
  );
}
