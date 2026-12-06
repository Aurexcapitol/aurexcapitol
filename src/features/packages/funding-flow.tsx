"use client";

import { Check, Copy, Loader2, Paperclip, X } from "lucide-react";
import { useActionState, useId, useRef, useState, useTransition } from "react";
import { Field, Input } from "@/components/ui/field";
import { FormMessage } from "@/features/auth/components/form-parts";
import { createClient } from "@/lib/supabase/client";
import { cn, formatUsd } from "@/lib/utils";
import { createProofUpload, submitDeposit, type ActionState } from "./actions";
import type { Wallet } from "./data";

export type FlowWallet = Wallet & { qrSvg: string };

/**
 * Steps 2 and 3: pick a coin/network, send to the shown address, then submit
 * the amount, TXID and an optional screenshot. The screenshot goes straight to
 * private storage through a one-time signed URL; only its path is submitted.
 */
export function FundingFlow({
  wallets,
  acceptanceId,
  rangeText,
  rates,
}: {
  wallets: FlowWallet[];
  acceptanceId: string;
  rangeText: string;
  /** Indicative USD prices for BTC/ETH (the real rate is locked on submit). */
  rates: Partial<Record<"BTC" | "ETH", number>>;
}) {
  const [walletId, setWalletId] = useState(wallets[0]?.id);
  const wallet = wallets.find((w) => w.id === walletId) ?? wallets[0];
  const [amount, setAmount] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [state, action] = useActionState<ActionState, FormData>(submitDeposit, {});
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const fileId = useId();

  if (!wallet) {
    return (
      <p className="text-ink-2 text-sm">
        No deposit wallets are configured for this tier yet. Contact support.
      </p>
    );
  }

  const stable = wallet.coin === "USDT" || wallet.coin === "USDC";
  const rate = stable ? 1 : rates[wallet.coin as "BTC" | "ETH"];
  const n = Number(amount);
  const usdPreview = amount && Number.isFinite(n) && n > 0 && rate ? n * rate : null;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setUploadError(null);
    startTransition(async () => {
      if (file) {
        const slot = await createProofUpload(file.type, file.size);
        if ("error" in slot) {
          setUploadError(slot.error);
          return;
        }
        const { error } = await createClient()
          .storage.from("deposit-proofs")
          .uploadToSignedUrl(slot.path, slot.token, file, { contentType: file.type });
        if (error) {
          setUploadError("The screenshot didn't upload. Try again or submit without it.");
          return;
        }
        fd.set("proofPath", slot.path);
      }
      // Dispatch inside a transition again: the await above ends the first one.
      startTransition(() => action(fd));
    });
  }

  return (
    <div className="grid grid-cols-4 gap-x-4 md:grid-cols-12 md:gap-x-6">
      {/* Step 2: send */}
      <section aria-labelledby="send-title" className="col-span-4 md:col-span-6">
        <StepHead n="02" id="send-title" title="Send your deposit" />

        <div role="radiogroup" aria-label="Coin and network" className="mt-5 flex flex-wrap gap-2">
          {wallets.map((w) => (
            <button
              key={w.id}
              type="button"
              role="radio"
              aria-checked={w.id === wallet.id}
              onClick={() => setWalletId(w.id)}
              className={cn(
                "l-btn min-h-10 px-4",
                w.id === wallet.id ? "l-btn--primary" : "l-btn--secondary border-rule-strong",
              )}
            >
              {w.coin}
              <span className={cn("text-xs", w.id === wallet.id ? "opacity-70" : "text-ink-3")}>
                {w.network}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-6 flex flex-col gap-6 sm:flex-row">
          <div
            className="size-40 shrink-0 bg-white p-2 [&_svg]:size-full"
            role="img"
            aria-label={`QR code for the ${wallet.coin} ${wallet.network} deposit address`}
            dangerouslySetInnerHTML={{ __html: wallet.qrSvg }}
          />
          <div className="min-w-0 flex-1">
            <p className="text-ink-3 text-xs">
              {wallet.coin} deposit address · {wallet.network} network
            </p>
            <p className="text-ink mt-2 font-mono text-sm leading-relaxed break-all">
              {wallet.address}
            </p>
            <CopyButton value={wallet.address} />
          </div>
        </div>

        <dl className="mt-6 text-sm">
          <Line label="Network" value={`${wallet.network} only`} strong />
          <Line label="Amount" value={rangeText} />
          {!stable && rate ? (
            <Line
              label="Indicative price"
              value={`1 ${wallet.coin} ≈ ${formatUsd(rate)} (locked when you submit)`}
            />
          ) : null}
        </dl>
        {wallet.instructions ? (
          <p className="border-rule text-ink-2 mt-4 border border-l-2 border-l-[var(--l-caution)] px-4 py-3 text-sm leading-relaxed">
            {wallet.instructions} Funds sent on another network may be lost.
          </p>
        ) : null}
      </section>

      {/* Step 3: submit */}
      <section
        aria-labelledby="submit-title"
        className="col-span-4 mt-14 md:col-span-5 md:col-start-8 md:mt-0"
      >
        <StepHead n="03" id="submit-title" title="Submit for review" />
        <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-5" noValidate>
          <FormMessage
            message={
              uploadError ??
              (state.field === "amount" || state.field === "txid" ? undefined : state.message)
            }
            ok={false}
          />
          <input type="hidden" name="acceptanceId" value={acceptanceId} />
          <input type="hidden" name="walletId" value={wallet.id} />

          <Field
            id="amount"
            label={`Amount sent (${wallet.coin})`}
            hint={
              usdPreview !== null
                ? `≈ ${formatUsd(usdPreview)}${stable ? "" : " at the indicative price"}`
                : "Exactly as sent, before any exchange withdrawal fee."
            }
            error={state.field === "amount" ? state.message : undefined}
          >
            <Input
              id="amount"
              name="amount"
              inputMode="decimal"
              autoComplete="off"
              placeholder={stable ? "1500.00" : "0.25"}
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
              aria-invalid={state.field === "amount"}
              required
            />
          </Field>

          <Field
            id="txid"
            label="Transaction hash (TXID)"
            hint="Copy it from your wallet or exchange once the transfer is sent."
            error={state.field === "txid" ? state.message : undefined}
          >
            <Input
              id="txid"
              name="txid"
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
              aria-invalid={state.field === "txid"}
              required
            />
          </Field>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={fileId} className="text-ink text-sm font-medium">
              Payment screenshot <span className="text-ink-3 font-normal">(optional)</span>
            </label>
            <input
              ref={fileInput}
              id={fileId}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
              className="sr-only"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            {file ? (
              <div className="border-rule-strong flex min-h-11 items-center justify-between gap-3 border px-3 text-sm">
                <span className="text-ink flex min-w-0 items-center gap-2">
                  <Paperclip aria-hidden className="text-ink-3 size-4 shrink-0" />
                  <span className="truncate">{file.name}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    if (fileInput.current) fileInput.current.value = "";
                  }}
                  className="text-ink-2 hover:text-ink -mr-2 flex size-9 items-center justify-center"
                  aria-label="Remove screenshot"
                >
                  <X aria-hidden className="size-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="border-rule-strong text-ink-2 hover:text-ink hover:border-ink flex min-h-11 items-center gap-2 border border-dashed px-3 text-sm transition-colors duration-150"
              >
                <Paperclip aria-hidden className="size-4" />
                Attach JPG, PNG or PDF, up to 10 MB
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={pending}
            aria-busy={pending}
            className="l-btn l-btn--primary l-btn--lg w-full disabled:opacity-60"
          >
            {pending ? (
              <>
                <Loader2 aria-hidden className="size-4 animate-spin" />
                Submitting…
              </>
            ) : (
              "Submit deposit for review"
            )}
          </button>
          <p className="text-ink-3 text-xs leading-relaxed">
            Each transaction hash can be used once. We match it on-chain and credit the amount
            actually received. Your cycle starts the day after approval.
          </p>
        </form>
      </section>
    </div>
  );
}

export function StepHead({ n, title, id }: { n: string; title: string; id?: string }) {
  return (
    <div className="border-ink flex items-baseline gap-4 border-t-2 pt-4">
      <span className="text-ink-3 t-index">{n}</span>
      <h2 id={id} className="text-base font-medium">
        {title}
      </h2>
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="border-rule flex justify-between gap-4 border-b py-2.5">
      <dt className="text-ink-3 shrink-0">{label}</dt>
      <dd className={cn("text-right", strong ? "text-ink font-medium" : "text-ink")}>{value}</dd>
    </div>
  );
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          /* clipboard blocked: the address is selectable text */
        }
      }}
      className="l-btn l-btn--secondary mt-4 min-h-10 px-4"
    >
      {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
      <span aria-live="polite">{copied ? "Copied" : "Copy address"}</span>
    </button>
  );
}
