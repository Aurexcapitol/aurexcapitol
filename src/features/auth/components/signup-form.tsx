"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Field, Input } from "@/components/ui/field";
import { signUp } from "../actions";
import type { FormState } from "../schemas";
import { authLink, FormMessage, PasswordChecklist, SubmitButton } from "./form-parts";

export function SignupForm({ referralCode }: { referralCode?: string }) {
  const [state, action] = useActionState<FormState, FormData>(signUp, {});
  const [password, setPassword] = useState("");
  const err = state.fieldErrors ?? {};

  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      {referralCode ? (
        <p className="border-rule text-ink-2 flex justify-between gap-4 border-b pb-3 text-sm">
          <span>Referral code applied</span>
          <span className="text-ink font-mono">{referralCode}</span>
        </p>
      ) : null}

      <Field id="fullName" label="Full name" error={err.fullName}>
        <Input
          id="fullName"
          name="fullName"
          autoComplete="name"
          required
          defaultValue={state.values?.fullName}
          aria-invalid={Boolean(err.fullName)}
        />
      </Field>
      <Field id="email" label="Email" error={err.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          defaultValue={state.values?.email}
          aria-invalid={Boolean(err.email)}
        />
      </Field>
      <Field id="password" label="Password" error={err.password}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={Boolean(err.password)}
          aria-describedby="password-rules"
        />
        <PasswordChecklist id="password-rules" value={password} />
      </Field>
      <Field id="confirmPassword" label="Confirm password" error={err.confirmPassword}>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          aria-invalid={Boolean(err.confirmPassword)}
        />
      </Field>

      <div className="flex flex-col gap-1.5">
        <label className="text-ink-2 flex items-start gap-3 text-sm leading-relaxed">
          <input
            type="checkbox"
            name="acceptTerms"
            required
            className="mt-0.5 size-5 shrink-0 accent-[var(--l-ink)]"
            aria-invalid={Boolean(err.acceptTerms)}
          />
          <span>
            I accept the{" "}
            <Link href="/legal/terms" className={authLink}>
              Terms of Profit-Sharing
            </Link>{" "}
            and{" "}
            <Link href="/legal/risk" className={authLink}>
              Risk Disclosure
            </Link>
            , and understand returns are variable targets, not guarantees.
          </span>
        </label>
        {err.acceptTerms ? (
          <p role="alert" className="text-critical text-xs">
            {err.acceptTerms[0]}
          </p>
        ) : null}
      </div>

      <SubmitButton pendingLabel="Creating account…">Create account</SubmitButton>
    </form>
  );
}
