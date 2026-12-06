"use client";

import { Loader2 } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Field, Textarea } from "@/components/ui/field";
import { FormMessage } from "@/features/auth/components/form-parts";
import { FilePick } from "@/features/settings/parts";
import { createClient } from "@/lib/supabase/client";
import { createTicketUpload, postReply, type SupportState } from "./actions";

export function ReplyForm({ ticketId, reopens }: { ticketId: string; reopens: boolean }) {
  const [state, action] = useActionState<SupportState, FormData>(postReply, {});
  const [pending, startTransition] = useTransition();
  const [file, setFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  // Clear the composer once a message is accepted.
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setUploadError(null);
    startTransition(async () => {
      if (file) {
        const slot = await createTicketUpload(file.type, file.size);
        if ("error" in slot) {
          setUploadError(slot.error);
          return;
        }
        const { error } = await createClient()
          .storage.from("ticket-attachments")
          .uploadToSignedUrl(slot.path, slot.token, file, { contentType: file.type });
        if (error) {
          setUploadError("The file didn't upload. Try again or send without it.");
          return;
        }
        fd.set("attachmentPath", slot.path);
      }
      startTransition(() => action(fd));
      setFile(null);
    });
  }

  return (
    <form ref={form} onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <FormMessage message={state.ok ? undefined : state.message} ok={false} />
      <input type="hidden" name="ticketId" value={ticketId} />
      <Field
        id="reply"
        label="Your reply"
        hint={reopens ? "Replying reopens this request." : undefined}
        error={state.fieldErrors?.body}
      >
        <Textarea
          id="reply"
          name="body"
          rows={4}
          maxLength={5000}
          aria-invalid={!!state.fieldErrors?.body}
          required
        />
      </Field>
      <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-[1fr_auto]">
        <FilePick
          label="Attachment (optional)"
          hint="Up to 10 MB."
          accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
          file={file}
          onChange={setFile}
          error={uploadError ?? undefined}
        />
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="l-btn l-btn--primary mb-6 px-6 disabled:opacity-60"
        >
          {pending ? (
            <>
              <Loader2 aria-hidden className="size-4 animate-spin" />
              Sending…
            </>
          ) : (
            "Send"
          )}
        </button>
      </div>
    </form>
  );
}
