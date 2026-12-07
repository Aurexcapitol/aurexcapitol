"use client";

import { useActionState } from "react";
import { Field, Input } from "@/components/ui/field";
import { sendAdminEmailCode, verifyAdminEmailCode } from "../email-otp-actions";
import type { FormState } from "../schemas";
import { FormMessage, SubmitButton } from "./form-parts";

/** Admin second factor by email: send a code to the operator inbox, then enter it. */
export function AdminEmailCodeForm({
  next,
  inbox,
  primary,
}: {
  next?: string;
  /** Masked recipient, e.g. a•••02@gmail.com */
  inbox: string;
  /** Solid buttons when this is the main option on the page. */
  primary: boolean;
}) {
  const [sent, send] = useActionState<FormState, FormData>(sendAdminEmailCode, {});
  const [checked, verify] = useActionState<FormState, FormData>(verifyAdminEmailCode, {});
  const codeSent = Boolean(sent.ok);

  return (
    <div className="flex flex-col gap-4">
      <form action={send} className="flex flex-col gap-3">
        {!codeSent ? (
          <p className="text-ink-2 text-sm">
            We&apos;ll email a 6-digit code to the operations inbox{" "}
            <span className="text-ink font-medium">{inbox}</span>.
          </p>
        ) : null}
        <FormMessage message={sent.message} ok={sent.ok} />
        <SubmitButton
          pendingLabel="Sending…"
          variant={codeSent || !primary ? "secondary" : "primary"}
        >
          {codeSent ? "Send a new code" : "Email me a code"}
        </SubmitButton>
      </form>

      {codeSent ? (
        <form action={verify} className="flex flex-col gap-4" noValidate>
          <FormMessage message={checked.message} />
          <input type="hidden" name="next" value={next ?? ""} />
          <Field id="email-code" label="Code from the email" error={checked.fieldErrors?.code}>
            <Input
              id="email-code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              className="num text-center font-mono text-lg tracking-[0.5em]"
              aria-invalid={Boolean(checked.fieldErrors?.code)}
            />
          </Field>
          <SubmitButton pendingLabel="Verifying…">Verify email code</SubmitButton>
        </form>
      ) : null}
    </div>
  );
}
