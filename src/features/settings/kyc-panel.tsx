"use client";

import { Loader2 } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Field, Input, Select } from "@/components/ui/field";
import { FormMessage } from "@/features/auth/components/form-parts";
import { createClient } from "@/lib/supabase/client";
import { cn, formatDate } from "@/lib/utils";
import { createKycUpload, submitKyc, type SettingsState } from "./actions";
import type { CountryOption } from "./countries";
import type { KycStatus, KycSubmission } from "./data";
import { FilePick, Notice } from "./parts";
import { ID_TYPES, kycFieldsSchema, type IdType } from "./schemas";

const DOC_TYPES = "image/jpeg,image/png,image/webp,image/heic,application/pdf";
const PHOTO_TYPES = "image/jpeg,image/png,image/webp,image/heic";

type Docs = { front: File | null; back: File | null; selfie: File | null };

export function KycPanel({
  status,
  rejectionReason,
  latest,
  countries,
  countryLabel,
  defaultName,
  maxDob,
}: {
  status: KycStatus;
  rejectionReason: string | null;
  latest: KycSubmission | null;
  countries: CountryOption[];
  /** Display name of the latest submission's country. */
  countryLabel: string | null;
  defaultName: string;
  /** Latest adult date of birth, computed on the server so both renders agree. */
  maxDob: string;
}) {
  if (status === "APPROVED") {
    return (
      <Notice tone="ok" title="Identity verified">
        {latest
          ? `${latest.legalName} · ${countryLabel ?? latest.country} · ${ID_TYPES[latest.idType]}. Approved ${formatDate(latest.reviewedAt ?? latest.submittedAt)}.`
          : "Your identity has been verified."}{" "}
        Withdrawals and VIP tiers are open to you.
      </Notice>
    );
  }

  if (status === "PENDING") {
    return (
      <Notice tone="wait" title="Documents under review">
        Submitted {latest ? formatDate(latest.submittedAt) : "recently"}. We email you as soon as
        they are reviewed. Your profit keeps accruing in the meantime.
      </Notice>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {status === "REJECTED" ? (
        <Notice tone="bad" title="Verification not approved">
          {rejectionReason ? <>Reason: {rejectionReason}. </> : null}
          Correct this and submit again below.
        </Notice>
      ) : (
        <p className="text-ink-2 max-w-[60ch] text-sm leading-relaxed">
          Needed once, before your first withdrawal or a VIP tier. You can invest and earn while you
          are unverified.
        </p>
      )}
      <KycForm
        countries={countries}
        defaultName={latest?.legalName ?? defaultName}
        maxDob={maxDob}
      />
    </div>
  );
}

function KycForm({
  countries,
  defaultName,
  maxDob,
}: {
  countries: CountryOption[];
  defaultName: string;
  maxDob: string;
}) {
  const [state, action] = useActionState<SettingsState, FormData>(submitKyc, {});
  const [pending, startTransition] = useTransition();
  const [idType, setIdType] = useState<IdType>("PASSPORT");
  const [docs, setDocs] = useState<Docs>({ front: null, back: null, selfie: null });
  const [local, setLocal] = useState<Partial<Record<keyof Docs, string>>>({});
  const [localFields, setLocalFields] = useState<Partial<Record<string, string>>>({});
  const [uploadError, setUploadError] = useState<string | null>(null);
  const needsBack = idType !== "PASSPORT";
  // Browser-side errors win until the next submit; then the server's apply.
  const fe = { ...state.fieldErrors, ...localFields };

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const fields = kycFieldsSchema.safeParse(Object.fromEntries(form));
    const fieldErrors: Partial<Record<string, string>> = {};
    for (const issue of fields.error?.issues ?? []) {
      fieldErrors[String(issue.path[0])] ??= issue.message;
    }
    setLocalFields(fieldErrors);
    const missing: Partial<Record<keyof Docs, string>> = {};
    if (!docs.front) missing.front = "Attach the front of your ID";
    if (needsBack && !docs.back) missing.back = "Attach the back of your ID";
    if (!docs.selfie) missing.selfie = "Attach a selfie holding your ID";
    setLocal(missing);
    setUploadError(null);
    if (Object.keys(missing).length || !fields.success) return;

    const fd = form;
    startTransition(async () => {
      const supabase = createClient();
      const files: [keyof Docs, string][] = [
        ["front", "frontPath"],
        ...(needsBack ? ([["back", "backPath"]] as [keyof Docs, string][]) : []),
        ["selfie", "selfiePath"],
      ];
      for (const [key, field] of files) {
        const file = docs[key]!;
        const slot = await createKycUpload(file.type, file.size);
        if ("error" in slot) {
          setLocal({ [key]: slot.error });
          return;
        }
        const { error } = await supabase.storage
          .from("kyc-docs")
          .uploadToSignedUrl(slot.path, slot.token, file, { contentType: file.type });
        if (error) {
          setUploadError("A document didn't upload. Check your connection and try again.");
          return;
        }
        fd.set(field, slot.path);
      }
      startTransition(() => action(fd));
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <FormMessage message={uploadError ?? state.message} ok={state.ok} />

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field
          id="legalName"
          label="Full legal name"
          hint="Exactly as printed on your ID."
          error={fe.legalName}
          className="sm:col-span-2"
        >
          <Input
            id="legalName"
            name="legalName"
            autoComplete="name"
            defaultValue={defaultName}
            aria-invalid={!!fe.legalName}
            required
          />
        </Field>

        <Field id="dob" label="Date of birth" error={fe.dob}>
          <Input
            id="dob"
            name="dob"
            type="date"
            autoComplete="bday"
            min="1900-01-02"
            max={maxDob}
            aria-invalid={!!fe.dob}
            required
          />
        </Field>

        <Field id="country" label="Country of residence" error={fe.country}>
          <Select id="country" name="country" defaultValue="" aria-invalid={!!fe.country} required>
            <option value="" disabled>
              Choose…
            </option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <fieldset>
        <legend className="text-ink text-sm font-medium">ID document</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(ID_TYPES) as IdType[]).map((t) => (
            <label
              key={t}
              className={cn(
                "l-btn min-h-10 cursor-pointer px-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2",
                idType === t ? "l-btn--primary" : "l-btn--secondary border-rule-strong",
              )}
            >
              <input
                type="radio"
                name="idType"
                value={t}
                checked={idType === t}
                onChange={() => setIdType(t)}
                className="sr-only"
              />
              {ID_TYPES[t]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <FilePick
          label={idType === "PASSPORT" ? "Passport photo page" : "Front of ID"}
          hint="All four corners visible, no glare."
          accept={DOC_TYPES}
          file={docs.front}
          onChange={(f) => setDocs((d) => ({ ...d, front: f }))}
          error={local.front ?? fe.frontPath}
        />
        {needsBack ? (
          <FilePick
            label="Back of ID"
            hint="The reverse side of the same card."
            accept={DOC_TYPES}
            file={docs.back}
            onChange={(f) => setDocs((d) => ({ ...d, back: f }))}
            error={local.back ?? fe.backPath}
          />
        ) : null}
        <FilePick
          label="Selfie holding your ID"
          hint="Your face and the ID both clearly visible."
          accept={PHOTO_TYPES}
          file={docs.selfie}
          onChange={(f) => setDocs((d) => ({ ...d, selfie: f }))}
          error={local.selfie ?? fe.selfiePath}
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="l-btn l-btn--primary l-btn--lg w-full disabled:opacity-60 sm:w-auto sm:self-start"
      >
        {pending ? (
          <>
            <Loader2 aria-hidden className="size-4 animate-spin" />
            Uploading…
          </>
        ) : (
          "Submit for verification"
        )}
      </button>
      <p className="text-ink-3 max-w-[60ch] text-xs leading-relaxed">
        JPG, PNG, WebP, HEIC or PDF, up to 10 MB each. Documents are kept in private storage and
        only our compliance reviewers can open them, through links that expire after 15 minutes.
      </p>
    </form>
  );
}
