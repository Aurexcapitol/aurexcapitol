"use client";

import { useActionState, useState } from "react";
import { Field, Input } from "@/components/ui/field";
import { requestPasswordReset, resendConfirmation, updatePassword } from "../actions";
import type { FormState } from "../schemas";
import { FormMessage, PasswordChecklist, SubmitButton } from "./form-parts";

export function ForgotPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(requestPasswordReset, {});
  const err = state.fieldErrors ?? {};

  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <Field id="email" label="Email" error={err.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          aria-invalid={Boolean(err.email)}
        />
      </Field>
      <SubmitButton pendingLabel="Sending…">
        {state.ok ? "Send another link" : "Send recovery link"}
      </SubmitButton>
    </form>
  );
}

export function ResendConfirmationForm({ email }: { email?: string }) {
  const [state, action] = useActionState<FormState, FormData>(resendConfirmation, {});
  const err = state.fieldErrors ?? {};

  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      {email ? (
        <input type="hidden" name="email" value={email} />
      ) : (
        <Field id="email" label="Email" error={err.email}>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            aria-invalid={Boolean(err.email)}
          />
        </Field>
      )}
      <SubmitButton pendingLabel="Sending…">Resend confirmation email</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(updatePassword, {});
  const [password, setPassword] = useState("");
  const err = state.fieldErrors ?? {};

  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <Field id="password" label="New password" error={err.password}>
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
      <Field id="confirmPassword" label="Confirm new password" error={err.confirmPassword}>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          aria-invalid={Boolean(err.confirmPassword)}
        />
      </Field>
      <SubmitButton pendingLabel="Saving…">Save password and continue</SubmitButton>
    </form>
  );
}
