"use client";

import { Loader2 } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { FormMessage } from "@/features/auth/components/form-parts";
import { FilePick } from "@/features/settings/parts";
import { createClient } from "@/lib/supabase/client";
import { createTicket, createTicketUpload, type SupportState } from "./actions";
import type { LinkableTx } from "./data";
import { CATEGORIES, ticketSchema } from "./schemas";

const LABEL: Record<(typeof CATEGORIES)[number], string> = {
  DEPOSIT: "A deposit",
  WITHDRAWAL: "A withdrawal",
  CAPITAL_EXIT: "A capital exit",
  KYC: "Identity verification",
  ACCOUNT: "My account or security",
  REFERRAL: "Referrals",
  OTHER: "Something else",
};

export function NewTicketForm({ linkable }: { linkable: LinkableTx[] }) {
  const [state, action] = useActionState<SupportState, FormData>(createTicket, {});
  const [pending, startTransition] = useTransition();
  const [file, setFile] = useState<File | null>(null);
  const [local, setLocal] = useState<Partial<Record<string, string>>>({});
  const fe = { ...state.fieldErrors, ...local };
  const deposits = linkable.filter((l) => l.group === "Deposits");
  const withdrawals = linkable.filter((l) => l.group === "Withdrawals");

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const check = ticketSchema.safeParse(Object.fromEntries(fd));
    const errs: Record<string, string> = {};
    for (const i of check.error?.issues ?? []) errs[String(i.path[0])] ??= i.message;
    setLocal(errs);
    if (!check.success) return;

    startTransition(async () => {
      if (file) {
        const slot = await createTicketUpload(file.type, file.size);
        if ("error" in slot) {
          setLocal({ attachmentPath: slot.error });
          return;
        }
        const { error } = await createClient()
          .storage.from("ticket-attachments")
          .uploadToSignedUrl(slot.path, slot.token, file, { contentType: file.type });
        if (error) {
          setLocal({
            attachmentPath: "The screenshot didn't upload. Try again or send without it.",
          });
          return;
        }
        fd.set("attachmentPath", slot.path);
      }
      startTransition(() => action(fd));
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <FormMessage message={state.message} ok={false} />

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field id="category" label="What is it about?" error={fe.category}>
          <Select
            id="category"
            name="category"
            defaultValue=""
            aria-invalid={!!fe.category}
            required
          >
            <option value="" disabled>
              Choose…
            </option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {LABEL[c]}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          id="related"
          label={
            <>
              Transaction <span className="text-ink-3 font-normal">(optional)</span>
            </>
          }
          error={fe.related}
        >
          <Select id="related" name="related" defaultValue="" disabled={linkable.length === 0}>
            <option value="">{linkable.length ? "None" : "No transactions yet"}</option>
            {deposits.length ? (
              <optgroup label="Deposits">
                {deposits.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {withdrawals.length ? (
              <optgroup label="Withdrawals">
                {withdrawals.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </Select>
        </Field>
      </div>

      <Field id="subject" label="Subject" error={fe.subject}>
        <Input
          id="subject"
          name="subject"
          maxLength={140}
          autoComplete="off"
          aria-invalid={!!fe.subject}
          required
        />
      </Field>

      <Field
        id="body"
        label="Describe the issue"
        hint="Include dates, amounts and any transaction hash. Never share your password or 2FA codes."
        error={fe.body}
      >
        <Textarea
          id="body"
          name="body"
          rows={6}
          maxLength={5000}
          aria-invalid={!!fe.body}
          required
        />
      </Field>

      <FilePick
        label="Screenshot (optional)"
        hint="JPG, PNG, WebP, HEIC or PDF, up to 10 MB."
        accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
        file={file}
        onChange={setFile}
        error={fe.attachmentPath}
      />

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="l-btn l-btn--primary l-btn--lg w-full disabled:opacity-60 sm:w-auto sm:self-start"
      >
        {pending ? (
          <>
            <Loader2 aria-hidden className="size-4 animate-spin" />
            Sending…
          </>
        ) : (
          "Send request"
        )}
      </button>
    </form>
  );
}
