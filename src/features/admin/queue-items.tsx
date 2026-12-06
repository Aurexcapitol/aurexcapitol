"use client";

import { Check, Copy, ExternalLink, FileText } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Input, Textarea } from "@/components/ui/field";
import { cn, formatUsd } from "@/lib/utils";
import {
  approveDeposit,
  markPayoutPaid,
  rejectDeposit,
  rejectPayout,
  reviewKyc,
  type AdminResult,
} from "./actions";
import { Spinner, useAdminAction } from "./controls";
import type { DepositItem, KycItem, PayoutItem } from "./data";

const when = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

function waited(iso: string, now: number) {
  const h = Math.max(0, (now - new Date(iso).getTime()) / 3_600_000);
  if (h < 1) return { text: `${Math.max(1, Math.round(h * 60))} min`, hours: h };
  if (h < 48) return { text: `${Math.round(h)} h`, hours: h };
  return { text: `${Math.round(h / 24)} days`, hours: h };
}

export function CopyText({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
      className="text-ink-2 hover:text-ink -m-1 inline-flex size-8 shrink-0 items-center justify-center"
    >
      {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
    </button>
  );
}

function person(p: { name: string; email: string }) {
  return p.name && p.name !== p.email ? `${p.name} · ${p.email}` : p.email;
}

function Mono({ children }: { children: ReactNode }) {
  return <span className="font-mono text-[13px] break-all">{children}</span>;
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-ink-3">{k}</dt>
          <dd className="text-ink min-w-0">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function ItemShell({
  title,
  meta,
  age,
  children,
  actions,
}: {
  title: ReactNode;
  meta: ReactNode;
  age?: { text: string; late: boolean };
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <li className="border-rule grid grid-cols-1 gap-6 border-b py-6 lg:grid-cols-[1fr_340px] lg:gap-10">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-ink text-base font-medium">{title}</p>
          {age ? (
            <span
              className={cn(
                "inline-flex items-center gap-2 text-xs tabular-nums",
                age.late ? "text-critical" : "text-ink-3",
              )}
            >
              {age.late ? <span aria-hidden className="bg-critical size-2" /> : null}
              Waiting {age.text}
            </span>
          ) : null}
        </div>
        <p className="text-ink-2 mt-0.5 text-sm break-all">{meta}</p>
        <div className="mt-4">{children}</div>
      </div>
      <div className="flex flex-col gap-3">{actions}</div>
    </li>
  );
}

/** Reject with a written reason; collapsed until needed. */
function RejectBox({
  noun,
  presets,
  onReject,
}: {
  noun: string;
  presets?: string[];
  onReject: (reason: string) => Promise<AdminResult>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { pending, run } = useAdminAction();
  const id = useId();

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="l-btn l-btn--quiet self-start px-0"
      >
        Reject {noun}…
      </button>
    );
  }
  return (
    <div className="border-rule flex flex-col gap-2 border-t pt-3">
      <label htmlFor={id} className="text-ink text-sm font-medium">
        Reason the investor will see
      </label>
      {presets?.length ? (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setReason(p)}
              className="border-rule text-ink-2 hover:text-ink hover:border-rule-strong border px-2 py-1 text-xs"
            >
              {p}
            </button>
          ))}
        </div>
      ) : null}
      <Textarea
        id={id}
        rows={2}
        value={reason}
        maxLength={500}
        onChange={(e) => setReason(e.target.value)}
        className="min-h-16"
      />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending || reason.trim().length < 5}
          aria-busy={pending}
          onClick={() => run(() => onReject(reason))}
          className="l-btn border-critical text-critical hover:bg-critical-wash border disabled:opacity-50"
        >
          {pending ? <Spinner /> : null}
          Reject
        </button>
        <button type="button" onClick={() => setOpen(false)} className="l-btn l-btn--quiet">
          Cancel
        </button>
      </div>
    </div>
  );
}

// ---- deposits ---------------------------------------------------------------------

export function DepositRow({ item, now }: { item: DepositItem; now: number }) {
  const [amount, setAmount] = useState(item.claimedUsd.toFixed(2));
  const { pending, run } = useAdminAction();
  const id = useId();
  const topUp = item.type === "UPGRADE_TOPUP";
  const value = Number(amount);
  const total = (topUp ? (item.current?.principal ?? 0) : 0) + (Number.isFinite(value) ? value : 0);
  const outOfRange =
    Number.isFinite(value) &&
    value > 0 &&
    (total < item.packageMin || (item.packageMax !== null && total > item.packageMax));
  const differs = Number.isFinite(value) && Math.abs(value - item.claimedUsd) >= 0.01;
  const age = waited(item.createdAt, now);

  return (
    <ItemShell
      title={
        <>
          {formatUsd(item.claimedUsd)} · {topUp ? "Top-up" : "New investment"} · {item.packageName}
        </>
      }
      meta={person(item.investor)}
      age={{ text: age.text, late: age.hours > 24 }}
      actions={
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className="text-ink text-sm font-medium">
              USD actually received
            </label>
            <Input
              id={id}
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-describedby={`${id}-hint`}
            />
            <p id={`${id}-hint`} className="text-ink-2 text-xs leading-relaxed">
              {outOfRange
                ? `Heads up: ${formatUsd(total)} is outside ${item.packageName}'s range. You can still approve.`
                : differs
                  ? `Differs from the ${formatUsd(item.claimedUsd)} claimed. The investor is told the credited amount.`
                  : "Check the transaction on-chain before approving."}
            </p>
          </div>
          <button
            type="button"
            disabled={pending || !(value > 0)}
            aria-busy={pending}
            onClick={() => run(() => approveDeposit(item.id, amount))}
            className="l-btn l-btn--primary disabled:opacity-50"
          >
            {pending ? <Spinner /> : null}
            Approve {value > 0 ? formatUsd(value) : ""}
          </button>
          <RejectBox
            noun="deposit"
            presets={[
              "Transaction not found on-chain",
              "Sent to the wrong network",
              "Amount received does not match",
            ]}
            onReject={(r) => rejectDeposit(item.id, r)}
          />
        </>
      }
    >
      <Facts
        rows={[
          [
            "Sent",
            <>
              {item.coinAmount.toLocaleString("en-US", { maximumFractionDigits: 10 })} {item.coin}{" "}
              on {item.network}
              {item.rateSource !== "STABLE_PEG" ? (
                <span className="text-ink-3">
                  {" "}
                  at {formatUsd(item.rate)} ({item.rateSource.toLowerCase()})
                </span>
              ) : null}
            </>,
          ],
          [
            "TXID",
            <span key="tx" className="flex items-start gap-2">
              <Mono>{item.txid}</Mono>
              <CopyText value={item.txid} label="transaction hash" />
            </span>,
          ],
          [
            "Proof",
            item.proofUrl ? (
              <a
                key="proof"
                href={item.proofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 underline decoration-1 underline-offset-4"
              >
                {item.proofIsPdf ? "Open PDF" : "Open screenshot"}
                <ExternalLink aria-hidden className="size-3.5" />
              </a>
            ) : (
              <span key="noproof" className="text-ink-3">
                None uploaded
              </span>
            ),
          ],
          ...(topUp && item.current
            ? ([
                [
                  "Current",
                  <>
                    {formatUsd(item.current.principal)} on {item.current.packageName}
                    {item.current.accrued > 0 ? (
                      <span className="text-ink-3">
                        {" "}
                        · {formatUsd(item.current.accrued)} accrued unlocks to withdrawable
                      </span>
                    ) : null}
                  </>,
                ],
              ] as [string, ReactNode][])
            : []),
          ["KYC", item.investor.kyc.replace("_", " ").toLowerCase()],
          ["Submitted", `${when.format(new Date(item.createdAt))} UTC`],
        ]}
      />
    </ItemShell>
  );
}

// ---- payouts ----------------------------------------------------------------------

export function PayoutRow({ item, now }: { item: PayoutItem; now: number }) {
  const [hash, setHash] = useState("");
  const { pending, run } = useAdminAction();
  const id = useId();
  const exit = item.type === "CAPITAL_EXIT";
  const age = waited(item.requestedAt, now);
  const validHash = /^[A-Za-z0-9:_-]{10,128}$/.test(hash.trim());

  return (
    <ItemShell
      title={
        <>
          Send {formatUsd(item.net)} {item.coin} · {item.network}
        </>
      }
      meta={person(item.investor)}
      age={{ text: age.text, late: age.hours > 36 }}
      actions={
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className="text-ink text-sm font-medium">
              Outgoing transaction hash
            </label>
            <Input
              id={id}
              value={hash}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setHash(e.target.value)}
              className="font-mono text-[13px]"
            />
          </div>
          <button
            type="button"
            disabled={pending || !validHash}
            aria-busy={pending}
            onClick={() =>
              run(
                () => markPayoutPaid(item.id, hash),
                () => setHash(""),
              )
            }
            className="l-btn l-btn--primary disabled:opacity-50"
          >
            {pending ? <Spinner /> : null}
            Mark paid
          </button>
          <RejectBox
            noun={exit ? "payout" : "withdrawal"}
            presets={
              exit
                ? ["Destination wallet needs re-verifying"]
                : ["Wallet failed our screening", "Duplicate request"]
            }
            onReject={(r) => rejectPayout(item.id, r)}
          />
        </>
      }
    >
      <Facts
        rows={[
          [
            "To wallet",
            <span key="w" className="flex items-start gap-2">
              <Mono>{item.wallet}</Mono>
              <CopyText value={item.wallet} label="wallet address" />
            </span>,
          ],
          [
            "Amount",
            <span key="a" className="tabular-nums">
              {formatUsd(item.gross)} − {formatUsd(item.fee)} fee ={" "}
              <strong className="font-medium">{formatUsd(item.net)}</strong>
              <CopyText value={item.net.toFixed(2)} label="net amount" />
            </span>,
          ],
          ["Type", exit ? "Capital exit (principal + prior profit)" : "Cycle profit"],
          ["Requested", `${when.format(new Date(item.requestedAt))} UTC`],
        ]}
      />
    </ItemShell>
  );
}

// ---- KYC --------------------------------------------------------------------------

const ID_LABEL: Record<string, string> = {
  PASSPORT: "Passport",
  NATIONAL_ID: "National ID",
  DRIVERS_LICENSE: "Driver's licence",
};

function age(dob: string, now: number) {
  const d = new Date(dob);
  const n = new Date(now);
  let a = n.getUTCFullYear() - d.getUTCFullYear();
  if (
    n.getUTCMonth() < d.getUTCMonth() ||
    (n.getUTCMonth() === d.getUTCMonth() && n.getUTCDate() < d.getUTCDate())
  )
    a--;
  return a;
}

export function KycRow({
  item,
  now,
  countryName,
}: {
  item: KycItem;
  now: number;
  countryName: string;
}) {
  const { pending, run } = useAdminAction();
  const waitedFor = waited(item.submittedAt, now);
  const nameMismatch =
    item.investor.profileName &&
    item.investor.profileName.trim().toLowerCase() !== item.legalName.trim().toLowerCase();

  return (
    <ItemShell
      title={item.legalName}
      meta={item.investor.email}
      age={{ text: waitedFor.text, late: waitedFor.hours > 24 }}
      actions={
        <>
          <p className="text-ink-2 text-sm leading-relaxed">
            Check the photo matches the selfie, the name and date of birth match the document, and
            the document is in date.
          </p>
          <button
            type="button"
            disabled={pending}
            aria-busy={pending}
            onClick={() => run(() => reviewKyc(item.id, true))}
            className="l-btn l-btn--primary disabled:opacity-50"
          >
            {pending ? <Spinner /> : null}
            Approve identity
          </button>
          <RejectBox
            noun="documents"
            presets={[
              "Photo is blurry or cropped",
              "Name does not match the document",
              "Document has expired",
              "Selfie does not show the ID",
            ]}
            onReject={(r) => reviewKyc(item.id, false, r)}
          />
        </>
      }
    >
      <Facts
        rows={[
          [
            "Date of birth",
            `${new Date(item.dob).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })} (${age(item.dob, now)})`,
          ],
          ["Country", countryName],
          ["Document", ID_LABEL[item.idType] ?? item.idType],
          [
            "Account name",
            nameMismatch ? (
              <span key="n" className="text-critical">
                {item.investor.profileName} (differs)
              </span>
            ) : (
              (item.investor.profileName ?? "—")
            ),
          ],
        ]}
      />
      <ul
        className="mt-5 grid grid-cols-3 gap-3"
        aria-label="Documents (links expire in 15 minutes)"
      >
        {item.docs.map((d) => (
          <li key={d.label}>
            {d.url ? (
              <a
                href={d.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group border-rule hover:border-ink block border"
              >
                {d.isPdf ? (
                  <span className="text-ink-2 flex aspect-[4/3] items-center justify-center">
                    <FileText aria-hidden className="size-6" />
                  </span>
                ) : (
                  // Signed, short-lived URL to a private bucket: next/image would cache it.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={d.url}
                    alt={`${d.label} for ${item.legalName}`}
                    className="aspect-[4/3] w-full object-cover"
                  />
                )}
                <span className="text-ink block px-2 py-1.5 text-xs">{d.label}</span>
              </a>
            ) : (
              <span className="border-rule text-ink-3 block border px-2 py-6 text-center text-xs">
                {d.label} missing
              </span>
            )}
          </li>
        ))}
      </ul>
    </ItemShell>
  );
}
