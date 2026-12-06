"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/features/auth/components/form-parts";
import { acceptRiskTerms, type ActionState } from "./actions";
import { RISK_TERMS } from "./risk-terms";

/** Step 1: the Variable Return & Risk Terms must be accepted before wallets show. */
export function TermsStep({ packageId, version }: { packageId: string; version: string }) {
  const [state, action] = useActionState<ActionState, FormData>(acceptRiskTerms, {});

  return (
    <form action={action} className="flex flex-col gap-6">
      <div
        tabIndex={0}
        role="region"
        aria-label="Variable Return and Risk Terms"
        className="border-rule-strong max-h-[26rem] overflow-y-auto border px-5 py-2"
      >
        <ol>
          {RISK_TERMS.map((t, i) => (
            <li key={t.title} className="border-rule flex gap-4 border-b py-4 last:border-b-0">
              <span className="text-ink-3 t-index w-5 shrink-0 pt-1">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <p className="text-ink text-sm font-medium">{t.title}</p>
                <p className="text-ink-2 mt-1 text-sm leading-relaxed">{t.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <p className="text-ink-3 -mt-3 text-xs">Terms version {version}</p>

      <FormMessage message={state.message} ok={state.ok} />
      <input type="hidden" name="packageId" value={packageId} />
      <label className="text-ink flex items-start gap-3 text-sm leading-relaxed">
        <input
          type="checkbox"
          name="accept"
          required
          className="mt-0.5 size-5 shrink-0 accent-[var(--l-ink)]"
          aria-invalid={state.field === "accept"}
        />
        I have read the Variable Return &amp; Risk Terms. I understand returns are variable targets,
        not guarantees, and that my capital is at risk.
      </label>
      <div className="sm:max-w-xs">
        <SubmitButton pendingLabel="Recording…">Accept and show wallets</SubmitButton>
      </div>
    </form>
  );
}
