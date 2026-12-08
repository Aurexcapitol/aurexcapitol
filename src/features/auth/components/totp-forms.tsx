"use client";

import { Copy, ShieldCheck } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import {
  confirmTotpEnrollment,
  startTotpEnrollment,
  verifyTotp,
  type EnrollState,
} from "../actions";
import type { FormState } from "../schemas";
import { FormMessage, SubmitButton } from "./form-parts";

function CodeInput({ error }: { error?: string[] }) {
  return (
    <Field id="code" label="6-digit code" error={error}>
      <Input
        id="code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d{6}"
        maxLength={6}
        required
        autoFocus
        className="num text-center font-mono text-lg tracking-[0.5em]"
        aria-invalid={Boolean(error)}
      />
    </Field>
  );
}

/** Login challenge for a user with a verified factor. */
export function TotpChallengeForm({ factorId, next }: { factorId: string; next?: string }) {
  const [state, action] = useActionState<FormState, FormData>(verifyTotp, {});
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <input type="hidden" name="factorId" value={factorId} />
      <input type="hidden" name="next" value={next ?? ""} />
      <CodeInput error={state.fieldErrors?.code} />
      <SubmitButton pendingLabel="Verifying…">Verify</SubmitButton>
    </form>
  );
}

/** First-time TOTP enrolment: QR code, manual secret, confirm with a code. */
export function TotpEnrollForm({ next }: { next?: string }) {
  const [enrollment, setEnrollment] = useState<EnrollState | null>(null);
  const [starting, startTransition] = useTransition();
  const [state, action] = useActionState<EnrollState, FormData>(confirmTotpEnrollment, {});
  const [copied, setCopied] = useState(false);

  if (!enrollment) {
    return (
      <Button
        className="w-full"
        disabled={starting}
        onClick={() => startTransition(async () => setEnrollment(await startTotpEnrollment()))}
      >
        {starting ? "Preparing…" : "Set up authenticator app"}
      </Button>
    );
  }

  if (!enrollment.factorId || !enrollment.qrCode) {
    return <FormMessage message={enrollment.message ?? "Couldn't start setup."} />;
  }

  return (
    <div className="flex flex-col gap-5">
      <ol className="text-ink-2 list-decimal space-y-1 pl-5 text-sm">
        <li>Open an authenticator app (Google Authenticator, 1Password, Authy…).</li>
        <li>Scan the QR code, or enter the key manually.</li>
        <li>Enter the 6-digit code it shows.</li>
      </ol>

      <div className="flex justify-center">
        {/* Supabase returns the QR as an SVG data URI generated server-side. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={enrollment.qrCode}
          alt="QR code for your authenticator app"
          width={192}
          height={192}
          className="bg-white p-2"
        />
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-(--a-tint-border) bg-(--a-tint) px-3 py-2">
        <code className="text-ink flex-1 font-mono text-xs break-all">{enrollment.secret}</code>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Copy setup key"
          onClick={async () => {
            await navigator.clipboard.writeText(enrollment.secret ?? "");
            setCopied(true);
          }}
        >
          {copied ? (
            <ShieldCheck aria-hidden className="size-4" />
          ) : (
            <Copy aria-hidden className="size-4" />
          )}
        </Button>
      </div>

      <form action={action} className="flex flex-col gap-4" noValidate>
        <FormMessage message={state.message} ok={state.ok} />
        <input type="hidden" name="factorId" value={enrollment.factorId} />
        <input type="hidden" name="next" value={next ?? ""} />
        <CodeInput error={state.fieldErrors?.code} />
        <SubmitButton pendingLabel="Verifying…">Turn on two-factor</SubmitButton>
      </form>
    </div>
  );
}
