"use client";

import { Pencil, Plus } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import {
  deleteTestimonial,
  saveDepositWallet,
  savePayoutNetwork,
  saveTestimonial,
  setFeedEnabled,
  setPayoutOnFeed,
  updateGeneralSettings,
  type AdminResult,
  type GeneralInput,
  type NetworkInput,
  type TestimonialInput,
  type WalletInput,
} from "./actions";
import { Spinner, useAdminAction } from "./controls";
import type { DepositWallet, GeneralSettings, PayoutNetwork, Testimonial } from "./settings-data";

function Check({
  checked,
  onChange,
  children,
  note,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  note?: string;
}) {
  return (
    <label className="text-ink flex cursor-pointer items-start gap-3 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-5 shrink-0 accent-[var(--l-ink)]"
      />
      <span>
        {children}
        {note ? <span className="text-ink-3 block text-xs">{note}</span> : null}
      </span>
    </label>
  );
}

/** Button + modal form shared by the network, wallet and testimonial editors. */
function Editor({
  label,
  edit,
  title,
  description,
  submitLabel,
  onSubmit,
  extraFooter,
  children,
}: {
  label: string;
  edit: boolean;
  title: string;
  description?: string;
  submitLabel: string;
  onSubmit: () => Promise<AdminResult>;
  extraFooter?: (close: () => void) => ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAdminAction();
  const close = () => setOpen(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={edit ? label : undefined}
        className={cn("l-btn", edit ? "l-btn--quiet px-2" : "l-btn--secondary")}
      >
        {edit ? <Pencil aria-hidden className="size-4" /> : <Plus aria-hidden className="size-4" />}
        {edit ? <span className="sr-only">{label}</span> : label}
      </button>
      <Modal
        open={open}
        onClose={close}
        title={title}
        description={description}
        footer={
          <>
            {extraFooter?.(close)}
            <button type="button" onClick={close} className="l-btn l-btn--quiet">
              Cancel
            </button>
            <button
              type="button"
              disabled={pending}
              aria-busy={pending}
              onClick={() => run(onSubmit, close)}
              className="l-btn l-btn--primary disabled:opacity-50"
            >
              {pending ? <Spinner /> : null}
              {submitLabel}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-4">{children}</div>
      </Modal>
    </>
  );
}

// ---- A. general -----------------------------------------------------------------------

export function GeneralForm({ g }: { g: GeneralSettings }) {
  const base = useId();
  const [v, setV] = useState<GeneralInput>({
    referralPct: String(g.referralPct),
    minWithdrawal: String(g.minWithdrawal),
    whatsappUrl: g.whatsappUrl,
    telegramUrl: g.telegramUrl,
    legalName: g.legalName,
    jurisdiction: g.jurisdiction,
    supportEmail: g.supportEmail,
    supportWhatsapp: g.supportWhatsapp,
    supportTelegram: g.supportTelegram,
  });
  const { pending, run } = useAdminAction();
  const set = (k: keyof GeneralInput) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));
  const f = (k: string) => `${base}-${k}`;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateGeneralSettings(v));
      }}
      className="flex flex-col gap-8"
    >
      <div className="grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2">
        <Field
          id={f("min")}
          label="Minimum withdrawal (USD)"
          hint="Smallest profit payout an investor can request."
        >
          <Input
            id={f("min")}
            inputMode="decimal"
            value={v.minWithdrawal}
            onChange={set("minWithdrawal")}
          />
        </Field>
        <Field
          id={f("ref")}
          label="Referral commission (%)"
          hint="Share of each referee's daily profit, 0 to 50. Applies from the next run."
        >
          <Input
            id={f("ref")}
            inputMode="decimal"
            value={v.referralPct}
            onChange={set("referralPct")}
          />
        </Field>
        <Field id={f("wa")} label="VIP chat: WhatsApp link" hint="Optional. https:// only.">
          <Input
            id={f("wa")}
            type="url"
            placeholder="https://wa.me/…"
            value={v.whatsappUrl}
            onChange={set("whatsappUrl")}
          />
        </Field>
        <Field id={f("tg")} label="VIP chat: Telegram link" hint="Optional. https:// only.">
          <Input
            id={f("tg")}
            type="url"
            placeholder="https://t.me/…"
            value={v.telegramUrl}
            onChange={set("telegramUrl")}
          />
        </Field>
        <Field id={f("legal")} label="Legal entity name" hint="Shown in the site footer.">
          <Input id={f("legal")} value={v.legalName} onChange={set("legalName")} maxLength={160} />
        </Field>
        <Field id={f("jur")} label="Jurisdiction" hint="Shown in the site footer.">
          <Input
            id={f("jur")}
            value={v.jurisdiction}
            onChange={set("jurisdiction")}
            maxLength={160}
          />
        </Field>
        <Field id={f("mail")} label="Support email" hint="Shown publicly and used as reply-to.">
          <Input
            id={f("mail")}
            type="email"
            value={v.supportEmail}
            onChange={set("supportEmail")}
          />
        </Field>
        <Field
          id={f("swa")}
          label="Support chat: WhatsApp"
          hint="Number with country code (+234 801 234 5678) or a wa.me link. Shown to everyone in the chat button. Leave empty to hide."
        >
          <Input
            id={f("swa")}
            inputMode="tel"
            autoComplete="off"
            placeholder="+234 801 234 5678"
            value={v.supportWhatsapp}
            onChange={set("supportWhatsapp")}
          />
        </Field>
        <Field
          id={f("stg")}
          label="Support chat: Telegram"
          hint="@username, number with country code, or a t.me link. Shown to everyone in the chat button. Leave empty to hide."
        >
          <Input
            id={f("stg")}
            autoComplete="off"
            placeholder="@aurexsupport"
            value={v.supportTelegram}
            onChange={set("supportTelegram")}
          />
        </Field>
      </div>
      <div>
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="l-btn l-btn--primary disabled:opacity-50"
        >
          {pending ? <Spinner /> : null}
          Save settings
        </button>
      </div>
    </form>
  );
}

// ---- B. payout networks ----------------------------------------------------------------

export function NetworkEditor({ n }: { n: PayoutNetwork | null }) {
  const base = useId();
  const [v, setV] = useState<NetworkInput>({
    coin: n?.coin ?? "USDT",
    network: n?.network ?? "",
    fee: n ? String(n.fee) : "1",
    explorerUrl: n?.explorerUrl ?? "",
    active: n?.active ?? true,
  });
  const pausing = !!n && n.active && !v.active && n.investors > 0;
  return (
    <Editor
      label={n ? `Edit ${n.coin} ${n.network}` : "Add payout network"}
      edit={!!n}
      title={n ? `${n.coin} on ${n.network}` : "Add a payout network"}
      description="Investors choose a payout network in Settings. The flat fee is taken from each payout on it."
      submitLabel={n ? "Save network" : "Add network"}
      onSubmit={() => savePayoutNetwork(n?.id ?? null, v)}
    >
      <div className="grid grid-cols-2 gap-4">
        <Field id={`${base}-coin`} label="Coin">
          <Select
            id={`${base}-coin`}
            value={v.coin}
            onChange={(e) => setV({ ...v, coin: e.target.value })}
          >
            <option>USDT</option>
            <option>USDC</option>
          </Select>
        </Field>
        <Field id={`${base}-net`} label="Network">
          <Input
            id={`${base}-net`}
            placeholder="TRC20"
            value={v.network}
            onChange={(e) => setV({ ...v, network: e.target.value })}
          />
        </Field>
      </div>
      <Field id={`${base}-fee`} label="Flat fee per payout (USD)">
        <Input
          id={`${base}-fee`}
          inputMode="decimal"
          value={v.fee}
          onChange={(e) => setV({ ...v, fee: e.target.value })}
        />
      </Field>
      <Field
        id={`${base}-url`}
        label="Explorer link"
        hint="Optional. Put {txid} where the transaction hash goes; used for the public payout feed."
      >
        <Input
          id={`${base}-url`}
          placeholder="https://tronscan.org/#/transaction/{txid}"
          value={v.explorerUrl}
          onChange={(e) => setV({ ...v, explorerUrl: e.target.value })}
        />
      </Field>
      <Check
        checked={v.active}
        onChange={(active) => setV({ ...v, active })}
        note="Paused networks cannot be chosen and block new payouts on them."
      >
        Active
      </Check>
      {pausing ? (
        <p role="status" className="text-caution text-sm">
          {n!.investors} investor{n!.investors === 1 ? " uses" : "s use"} this network. They cannot
          request payouts until they switch network or you turn it back on.
        </p>
      ) : null}
    </Editor>
  );
}

// ---- C. deposit wallets ----------------------------------------------------------------

export function WalletEditor({ w }: { w: DepositWallet | null }) {
  const base = useId();
  const [v, setV] = useState<WalletInput>({
    coin: w?.coin ?? "USDT",
    network: w?.network ?? "",
    address: w?.address ?? "",
    instructions: w?.instructions ?? "",
    scope: w?.scope ?? "STANDARD_AND_VIP",
    active: w?.active ?? true,
  });
  const volatile = v.coin === "BTC" || v.coin === "ETH";
  const addressChanged = !!w && v.address.trim() !== w.address;
  return (
    <Editor
      label={w ? `Edit ${w.coin} ${w.network} wallet` : "Add deposit wallet"}
      edit={!!w}
      title={w ? `${w.coin} on ${w.network}` : "Add a deposit wallet"}
      description="Investors see active wallets only after accepting the risk terms, filtered by their tier."
      submitLabel={w ? "Save wallet" : "Add wallet"}
      onSubmit={() =>
        saveDepositWallet(w?.id ?? null, { ...v, scope: volatile ? "VIP_ONLY" : v.scope })
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <Field id={`${base}-coin`} label="Coin">
          <Select
            id={`${base}-coin`}
            value={v.coin}
            onChange={(e) => setV({ ...v, coin: e.target.value })}
          >
            <option>USDT</option>
            <option>USDC</option>
            <option>BTC</option>
            <option>ETH</option>
          </Select>
        </Field>
        <Field id={`${base}-net`} label="Network">
          <Input
            id={`${base}-net`}
            placeholder="TRC20"
            value={v.network}
            onChange={(e) => setV({ ...v, network: e.target.value })}
          />
        </Field>
      </div>
      <Field
        id={`${base}-addr`}
        label="Receiving address"
        hint={
          addressChanged
            ? "Check every character. Funds sent to a wrong address cannot be recovered."
            : undefined
        }
      >
        <Input
          id={`${base}-addr`}
          value={v.address}
          spellCheck={false}
          autoComplete="off"
          className="font-mono text-[13px]"
          onChange={(e) => setV({ ...v, address: e.target.value })}
        />
      </Field>
      <Field id={`${base}-ins`} label="Instructions" hint="Optional. Shown under the address.">
        <Textarea
          id={`${base}-ins`}
          rows={2}
          maxLength={500}
          className="min-h-16"
          value={v.instructions}
          onChange={(e) => setV({ ...v, instructions: e.target.value })}
        />
      </Field>
      <Field
        id={`${base}-scope`}
        label="Available to"
        hint={volatile ? "BTC and ETH are VIP-only." : undefined}
      >
        <Select
          id={`${base}-scope`}
          value={volatile ? "VIP_ONLY" : v.scope}
          disabled={volatile}
          onChange={(e) => setV({ ...v, scope: e.target.value })}
        >
          <option value="STANDARD_AND_VIP">All tiers</option>
          <option value="VIP_ONLY">VIP tiers only</option>
        </Select>
      </Field>
      <Check
        checked={v.active}
        onChange={(active) => setV({ ...v, active })}
        note="Inactive wallets are hidden from investors. Past deposits keep their record."
      >
        Active
      </Check>
    </Editor>
  );
}

// ---- D. homepage feed --------------------------------------------------------------------

export function FeedSwitch({ enabled }: { enabled: boolean }) {
  const { pending, run } = useAdminAction();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      disabled={pending}
      onClick={() => run(() => setFeedEnabled(!enabled))}
      className={cn("l-btn shrink-0", enabled ? "l-btn--secondary" : "l-btn--primary")}
    >
      {pending ? <Spinner /> : null}
      {enabled ? "Turn feed off" : "Turn feed on"}
    </button>
  );
}

export function FeedToggle({ id, shown }: { id: string; shown: boolean }) {
  const { pending, run } = useAdminAction();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => run(() => setPayoutOnFeed(id, !shown))}
      className="l-btn l-btn--quiet shrink-0 px-2 disabled:opacity-50"
    >
      {shown ? "Hide" : "Show"}
    </button>
  );
}

// ---- E. testimonials -----------------------------------------------------------------------

export function TestimonialEditor({ t, today }: { t: Testimonial | null; today: string }) {
  const base = useId();
  const [v, setV] = useState<TestimonialInput>({
    investorEmail: t?.investorEmail ?? "",
    name: t?.name ?? "",
    location: t?.location ?? "",
    body: t?.body ?? "",
    rating: t?.rating ? String(t.rating) : "",
    consentDate: t?.consentDate ?? "",
    published: t?.published ?? false,
    sortOrder: String(t?.sortOrder ?? 0),
  });
  const del = useAdminAction();
  const f = (k: string) => `${base}-${k}`;
  return (
    <Editor
      label={t ? `Edit testimonial from ${t.name}` : "Add testimonial"}
      edit={!!t}
      title={t ? `Testimonial from ${t.name}` : "Add a testimonial"}
      description="Real investors only: link the quote to their account and record when they agreed to it being published."
      submitLabel={t ? "Save testimonial" : "Add testimonial"}
      onSubmit={() => saveTestimonial(t?.id ?? null, v)}
      extraFooter={
        t
          ? (close) => (
              <button
                type="button"
                disabled={del.pending}
                onClick={() => del.run(() => deleteTestimonial(t.id), close)}
                className="l-btn l-btn--quiet text-critical mr-auto px-0"
              >
                Delete
              </button>
            )
          : undefined
      }
    >
      <Field
        id={f("email")}
        label="Investor account email"
        hint="Must have at least one approved deposit."
      >
        <Input
          id={f("email")}
          type="email"
          value={v.investorEmail}
          onChange={(e) => setV({ ...v, investorEmail: e.target.value })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field id={f("name")} label="Display name" hint="As agreed, e.g. Chidi O.">
          <Input
            id={f("name")}
            maxLength={60}
            value={v.name}
            onChange={(e) => setV({ ...v, name: e.target.value })}
          />
        </Field>
        <Field id={f("loc")} label="Location" hint="Optional.">
          <Input
            id={f("loc")}
            maxLength={60}
            value={v.location}
            onChange={(e) => setV({ ...v, location: e.target.value })}
          />
        </Field>
      </div>
      <Field id={f("body")} label="Quote" hint={`${v.body.trim().length}/600 characters`}>
        <Textarea
          id={f("body")}
          rows={4}
          maxLength={600}
          value={v.body}
          onChange={(e) => setV({ ...v, body: e.target.value })}
        />
      </Field>
      <div className="grid grid-cols-3 gap-4">
        <Field id={f("consent")} label="Consent given">
          <Input
            id={f("consent")}
            type="date"
            max={today}
            value={v.consentDate}
            onChange={(e) => setV({ ...v, consentDate: e.target.value })}
          />
        </Field>
        <Field id={f("rating")} label="Rating">
          <Select
            id={f("rating")}
            value={v.rating}
            onChange={(e) => setV({ ...v, rating: e.target.value })}
          >
            <option value="">None</option>
            {[5, 4, 3, 2, 1].map((r) => (
              <option key={r} value={r}>
                {r} / 5
              </option>
            ))}
          </Select>
        </Field>
        <Field id={f("sort")} label="Position">
          <Input
            id={f("sort")}
            inputMode="numeric"
            value={v.sortOrder}
            onChange={(e) => setV({ ...v, sortOrder: e.target.value })}
          />
        </Field>
      </div>
      <Check
        checked={v.published}
        onChange={(published) => setV({ ...v, published })}
        note="Published testimonials appear on the homepage."
      >
        Published
      </Check>
    </Editor>
  );
}
