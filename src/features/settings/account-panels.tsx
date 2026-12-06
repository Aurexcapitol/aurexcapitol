"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { Field, Input } from "@/components/ui/field";
import { FormMessage } from "@/features/auth/components/form-parts";
import { formatDate } from "@/lib/utils";
import { turnOffTwoFactor, updateName, type SettingsState } from "./actions";
import { StatusMark } from "./parts";

export function SecurityPanel({
  totpEnabled,
  isAdmin,
}: {
  totpEnabled: boolean;
  isAdmin: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<SettingsState>({});
  const [pending, startTransition] = useTransition();

  return (
    <div>
      <div className="border-rule border-b py-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-ink text-sm font-medium">Two-factor authentication</p>
            <p className="text-ink-2 mt-1 text-sm leading-relaxed">
              {totpEnabled
                ? "A code from your authenticator app is required at every sign-in."
                : "Add a code from an authenticator app to every sign-in."}
            </p>
          </div>
          <StatusMark tone={totpEnabled ? "ok" : "plain"}>{totpEnabled ? "On" : "Off"}</StatusMark>
        </div>

        <div className="mt-4">
          {!totpEnabled ? (
            <Link
              href={`/mfa/setup?next=${encodeURIComponent("/dashboard/settings")}`}
              className="l-btn l-btn--secondary px-4"
            >
              Set up two-factor
            </Link>
          ) : isAdmin ? (
            <p className="text-ink-3 text-xs">Required for admin accounts.</p>
          ) : confirming ? (
            <div className="flex flex-col gap-3">
              <p className="text-ink-2 text-sm">
                Turn off two-factor? Anyone with your password could then sign in.
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const r = await turnOffTwoFactor();
                      setResult(r);
                      if (r.ok) setConfirming(false);
                    })
                  }
                  className="l-btn border-critical text-critical px-4 disabled:opacity-60"
                >
                  {pending ? "Turning off…" : "Turn off"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className="l-btn l-btn--quiet px-4"
                >
                  Keep it on
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setResult({});
                setConfirming(true);
              }}
              className="l-btn l-btn--quiet -ml-3 px-3"
            >
              Turn off two-factor
            </button>
          )}
          {result.message ? (
            <div className="mt-3">
              <FormMessage message={result.message} ok={result.ok} />
            </div>
          ) : null}
        </div>
      </div>

      <div className="border-rule flex items-start justify-between gap-4 border-b py-4">
        <div>
          <p className="text-ink text-sm font-medium">Password</p>
          <p className="text-ink-2 mt-1 text-sm leading-relaxed">
            Change it with a reset link sent to your email.
          </p>
        </div>
        <Link href="/forgot-password" className="l-btn l-btn--quiet -mr-3 shrink-0 px-3">
          Reset password
        </Link>
      </div>
    </div>
  );
}

export function ProfilePanel({
  fullName,
  email,
  memberSince,
  referralCode,
}: {
  fullName: string;
  email: string;
  memberSince: string;
  referralCode: string;
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(updateName, {});
  return (
    <div>
      <form action={action} className="flex flex-col gap-3 py-4" noValidate>
        <Field
          id="fullName"
          label="Display name"
          hint="Shown in your dashboard. Your verified legal name is kept separately."
          error={state.fieldErrors?.fullName}
        >
          <div className="flex gap-2">
            <Input
              id="fullName"
              name="fullName"
              autoComplete="name"
              defaultValue={fullName}
              aria-invalid={!!state.fieldErrors?.fullName}
              required
            />
            <button
              type="submit"
              disabled={pending}
              className="l-btn l-btn--secondary shrink-0 px-4 disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        </Field>
        <FormMessage message={state.message} ok={state.ok} />
      </form>
      <dl className="text-sm">
        <div className="border-rule flex items-baseline justify-between gap-4 border-t border-b py-3">
          <dt className="text-ink-3">Email</dt>
          <dd className="text-ink min-w-0 truncate text-right font-medium">{email}</dd>
        </div>
        <div className="border-rule flex items-baseline justify-between gap-4 border-b py-3">
          <dt className="text-ink-3">Member since</dt>
          <dd className="text-ink text-right font-medium">{formatDate(memberSince)}</dd>
        </div>
        <div className="border-rule flex items-baseline justify-between gap-4 border-b py-3">
          <dt className="text-ink-3">Referral code</dt>
          <dd className="text-right">
            <Link
              href="/dashboard/referrals"
              className="text-ink font-mono font-medium underline decoration-1 underline-offset-4"
            >
              {referralCode}
            </Link>
          </dd>
        </div>
      </dl>
    </div>
  );
}
