"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field, Input } from "@/components/ui/field";
import { logIn } from "../actions";
import type { FormState } from "../schemas";
import { authLink, FormMessage, SubmitButton } from "./form-parts";

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState<FormState, FormData>(logIn, {});
  const err = state.fieldErrors ?? {};
  const email = state.values?.email ?? "";

  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <FormMessage
        ok={state.ok}
        message={
          state.code === "unconfirmed" ? (
            <>
              {state.message}{" "}
              <Link href={`/verify-email?email=${encodeURIComponent(email)}`} className={authLink}>
                Resend the link
              </Link>
            </>
          ) : (
            state.message
          )
        }
      />
      <input type="hidden" name="next" value={next ?? ""} />
      <Field id="email" label="Email" error={err.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          defaultValue={email}
          aria-invalid={Boolean(err.email)}
          aria-describedby={err.email ? "email-error" : undefined}
        />
      </Field>
      <Field
        id="password"
        label={
          <span className="flex items-baseline justify-between gap-4">
            Password
            <Link href="/forgot-password" className="text-ink-2 hover:text-ink text-sm font-normal">
              Forgot password?
            </Link>
          </span>
        }
        error={err.password}
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={Boolean(err.password)}
          aria-describedby={err.password ? "password-error" : undefined}
        />
      </Field>
      <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
    </form>
  );
}
