"use client";

import { CheckCircle2, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/features/settings/parts";
import { cn, formatUsd } from "@/lib/utils";
import { deleteTier, saveTier } from "./actions";
import { Spinner, useAdminAction } from "./controls";
import type { AdminTier, Visibility } from "./packages-data";

const COINS = ["USDT", "USDC", "BTC", "ETH"] as const;

const CREATED_NOTE: Record<Visibility, string> = {
  PUBLIC: "Investors can see it and deposit now.",
  SOLD_OUT: "It is listed as sold out, with a waitlist only.",
  HIDDEN_INVITE: "It is invite-only: grant access per investor from their Users page.",
};
type Coin = (typeof COINS)[number];

const VISIBILITY: { value: Visibility; label: string; note: string }[] = [
  { value: "PUBLIC", label: "Public", note: "Listed for everyone and open to new deposits." },
  {
    value: "SOLD_OUT",
    label: "Sold out",
    note: "Still listed, but only a waitlist. No new deposits.",
  },
  {
    value: "HIDDEN_INVITE",
    label: "Invite only",
    note: "Hidden. Grant access per investor from their Users page.",
  },
];

/** Another tier, as the form needs it for placement and suggestions. */
export type TierRef = {
  id: string;
  name: string;
  sortOrder: number;
  minDeposit: number;
  perks: string[];
};

type Pick = { value: string; label: string };

const usdPick = (v: number): Pick => ({
  value: String(v),
  label: v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: v % 1 ? 2 : 0,
  }),
});

const NAME_PICKS = ["Starter", "Growth", "Premium", "Elite", "Private Client", "Founders Pool"];
const BADGE_PICKS = ["Popular", "Best value", "New", "Limited", "Recommended", "VIP"];
const MIN_PICKS = [100, 250, 500, 1000, 5000, 10000];
const MAX_PICKS = [1000, 5000, 10000, 25000, 50000, 100000];
const PCT_PICKS = [5, 8, 10, 12, 15, 20].map((v) => ({ value: String(v), label: `${v}%` }));
const CYCLE_PICKS = [7, 14, 30, 60, 90].map((v) => ({ value: String(v), label: `${v} days` }));
const NOTICE_PICKS = [0, 3, 7, 10, 14, 30].map((v) => ({
  value: String(v),
  label: v === 0 ? "None" : `${v} days`,
}));
/** Perks offered even before any tier uses them; all describe real portal features. */
const BASE_PERKS = [
  "Daily accrual dashboard",
  "Cycle-end profit unlock",
  "Priority support queue",
  "Dedicated review",
];

/** Perks that only make sense when the tier has the matching setting. */
const PERK_NEEDS: [RegExp, (d: Draft) => boolean][] = [
  [/\b(btc|eth)\b/i, (d) => d.isVip],
  [/vip chat/i, (d) => d.vipChat],
  [/invite/i, (d) => d.visibility === "HIDDEN_INVITE"],
  [/waitlist/i, (d) => d.visibility === "SOLD_OUT"],
];

type Draft = {
  name: string;
  badge: string;
  description: string;
  minDeposit: string;
  maxDeposit: string;
  cycleDays: string;
  targetPct: string;
  exitNoticeDays: string;
  coins: Coin[];
  isVip: boolean;
  vipChat: boolean;
  perks: string[];
  visibility: Visibility;
  sortOrder: string;
};

function toDraft(t: AdminTier | null, nextSort: number): Draft {
  return {
    name: t?.name ?? "",
    badge: t?.badge ?? "",
    description: t?.description ?? "",
    minDeposit: t ? String(t.minDeposit) : "",
    maxDeposit: t?.maxDeposit != null ? String(t.maxDeposit) : "",
    cycleDays: t ? String(t.cycleDays) : "30",
    targetPct: t ? String(t.targetPct) : "",
    exitNoticeDays: t ? String(t.exitNoticeDays) : "7",
    coins: (t?.coins as Coin[]) ?? ["USDT", "USDC"],
    isVip: t?.isVip ?? false,
    vipChat: t?.vipChat ?? false,
    perks: t?.perks.length ? t.perks : [""],
    visibility: t?.visibility ?? "PUBLIC",
    sortOrder: String(t?.sortOrder ?? nextSort),
  };
}

const n = (v: string) => (v.trim() === "" ? NaN : Number(v));

/** Field-level checks mirrored from admin_save_package, for instant feedback. */
function check(d: Draft) {
  const e: Partial<Record<keyof Draft, string>> = {};
  const min = n(d.minDeposit);
  const max = n(d.maxDeposit);
  const cycle = n(d.cycleDays);
  const pct = n(d.targetPct);
  const notice = n(d.exitNoticeDays);
  if (d.name.trim().length < 2 || d.name.trim().length > 60) e.name = "2 to 60 characters";
  if (!(min > 0)) e.minDeposit = "Above zero";
  if (d.maxDeposit.trim() && !(max >= min)) e.maxDeposit = "At least the minimum, or empty";
  if (!Number.isInteger(cycle) || cycle < 1 || cycle > 365) e.cycleDays = "Whole days, 1 to 365";
  if (!(pct > 0 && pct <= 100)) e.targetPct = "Above 0, at most 100";
  if (!Number.isInteger(notice) || notice < 0 || notice > 90)
    e.exitNoticeDays = "Whole days, 0 to 90";
  if (!d.coins.length) e.coins = "Allow at least one coin";
  if (!Number.isInteger(n(d.sortOrder))) e.sortOrder = "A whole number";
  return e;
}

/** One-tap values under a field. The field stays editable for anything else. */
function Picks({
  label,
  options,
  value,
  onPick,
  toggle,
  numeric,
}: {
  label: string;
  options: Pick[];
  value: string;
  onPick: (v: string) => void;
  /** Picking the active option again clears the field. */
  toggle?: boolean;
  /** Compare as numbers, so "1000" matches "1000.00". */
  numeric?: boolean;
}) {
  if (!options.length) return null;
  const same = (a: string) =>
    numeric
      ? a.trim() !== "" && n(a) === n(value)
      : a.trim().toLowerCase() === value.trim().toLowerCase();
  return (
    <div role="group" aria-label={`Quick picks: ${label}`} className="a-picks">
      {options.map((o) => {
        const on = value.trim() === "" ? o.value === "" && numeric !== true : same(o.value);
        return (
          <button
            key={o.label}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(on && toggle ? "" : o.value)}
            className="a-pick"
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Where a sort number sits among the other tiers: index of the tier it follows, or -1. */
function placementOf(sort: number, others: TierRef[]) {
  let after = -1;
  others.forEach((t, i) => {
    if (t.sortOrder <= sort) after = i;
  });
  return after;
}

/** A sort number that lands right after others[after] (-1 = first in the list). */
function sortFor(after: number, others: TierRef[]) {
  if (!others.length) return 10;
  if (after < 0) return others[0].sortOrder - 10;
  const cur = others[after].sortOrder;
  const next = others[after + 1]?.sortOrder;
  if (next === undefined) return cur + 10;
  return next - cur >= 2 ? cur + Math.floor((next - cur) / 2) : cur + 1;
}

function Section({
  index,
  title,
  children,
}: {
  index: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="border-ink border-t-2 pt-4">
      <legend className="sr-only">{title}</legend>
      <p aria-hidden className="flex items-baseline gap-3">
        <span className="text-ink-3 t-index">{index}</span>
        <span className="text-ink text-base font-medium">{title}</span>
      </p>
      <div className="mt-5 grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function Check({
  checked,
  onChange,
  disabled,
  children,
  note,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  children: ReactNode;
  note?: string;
}) {
  return (
    <label
      className={cn(
        "flex items-start gap-3 text-sm",
        disabled ? "text-ink-3 cursor-not-allowed" : "text-ink cursor-pointer",
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-5 shrink-0 accent-[#7c3aed]"
      />
      <span>
        {children}
        {note ? <span className="text-ink-3 block text-xs">{note}</span> : null}
      </span>
    </label>
  );
}

function Preview({ d }: { d: Draft }) {
  const min = n(d.minDeposit);
  const max = n(d.maxDeposit);
  const pct = n(d.targetPct);
  const cycle = n(d.cycleDays);
  const perks = d.perks.map((p) => p.trim()).filter(Boolean);
  const range = !(min > 0)
    ? "—"
    : Number.isNaN(max)
      ? `${formatUsd(min)}+`
      : `${formatUsd(min)} – ${formatUsd(max)}`;
  return (
    <div className="a-glass rounded-3xl p-5">
      <p className="text-ink-3 t-index flex justify-between gap-3">
        <span>{d.badge.trim() || (d.isVip ? "VIP" : "Tier")}</span>
        <span>{VISIBILITY.find((v) => v.value === d.visibility)?.label}</span>
      </p>
      <p className="text-ink mt-3 text-2xl font-medium tracking-[-0.02em]">
        {d.name.trim() || "Untitled tier"}
      </p>
      {d.description.trim() ? (
        <p className="text-ink-2 mt-2 text-sm leading-relaxed">{d.description.trim()}</p>
      ) : null}
      <p className="text-ink mt-5 text-[2.5rem] leading-none font-medium tracking-[-0.04em] tabular-nums">
        {pct > 0 ? `${pct}%` : "—"}
      </p>
      <p className="text-ink-3 mt-2 text-xs">
        Target per {cycle > 0 ? `${cycle}-day` : "—"} cycle
        {pct > 0 && cycle > 0 ? ` · about ${(pct / cycle).toFixed(3)}% a day` : ""}. Not guaranteed.
      </p>
      <dl className="mt-5 text-sm">
        {[
          ["Deposit", range],
          ["Exit notice", d.exitNoticeDays.trim() ? `${d.exitNoticeDays} days` : "—"],
          ["Coins", d.coins.join(", ") || "—"],
          ["VIP chat", d.vipChat ? "Yes" : "No"],
        ].map(([k, v]) => (
          <div key={k} className="border-rule flex justify-between gap-4 border-b py-2">
            <dt className="text-ink-3">{k}</dt>
            <dd className="text-ink text-right">{v}</dd>
          </div>
        ))}
      </dl>
      {perks.length ? (
        <ul className="text-ink-2 mt-4 flex flex-col gap-1.5 text-sm">
          {perks.map((p, i) => (
            <li key={i} className="flex gap-2">
              <span
                aria-hidden
                className="mt-2 size-1.5 shrink-0 rounded-full bg-(image:--a-grad)"
              />
              {p}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function TierForm({
  tier,
  nextSort = 10,
  others: othersIn = [],
}: {
  tier: AdminTier | null;
  nextSort?: number;
  /** The other tiers, for placement and suggestions. */
  others?: TierRef[];
}) {
  const others = [...othersIn].sort((a, b) => a.sortOrder - b.sortOrder);
  const router = useRouter();
  const base = useId();
  const [d, setD] = useState<Draft>(() => toDraft(tier, nextSort));
  const [touched, setTouched] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [customSort, setCustomSort] = useState(false);
  // Set after a new tier is created: drives the confirmation pop-up while the
  // form underneath is already blank for the next tier.
  const [created, setCreated] = useState<{
    id: string;
    name: string;
    visibility: Visibility;
  } | null>(null);
  const { pending, run } = useAdminAction();
  const errors = check(d);
  const err = (k: keyof Draft) => (touched ? errors[k] : undefined);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  const termsChanged =
    !!tier &&
    (n(d.targetPct) !== tier.targetPct ||
      n(d.cycleDays) !== tier.cycleDays ||
      n(d.exitNoticeDays) !== tier.exitNoticeDays);
  const hidingFromInvestors =
    !!tier && tier.visibility === "PUBLIC" && d.visibility !== "PUBLIC" && tier.stats.investors > 0;

  function save() {
    setTouched(true);
    if (Object.keys(errors).length) return;
    run(
      () =>
        saveTier(tier?.id ?? null, {
          ...d,
          perks: d.perks.map((p) => p.trim()).filter(Boolean),
        }).then((r) => {
          if (r.ok && !tier && r.id) {
            setCreated({ id: r.id, name: d.name.trim(), visibility: d.visibility });
            // The next tier defaults to the end of the list (after the one just made).
            const sort = Number(d.sortOrder);
            const last = Math.max(
              Number.isFinite(sort) ? sort : 0,
              ...others.map((t) => t.sortOrder),
            );
            setD(toDraft(null, last + 10));
            setCustomSort(false);
            setTouched(false);
            window.scrollTo({ top: 0 });
            // Pull the new tier into the position list for the next one.
            router.refresh();
          }
          return r;
        }),
      undefined,
      undefined,
      { quietSuccess: !tier },
    );
  }

  const id = (k: string) => `${base}-${k}`;

  // Placement in the list, derived from the sort number.
  const sortNum = n(d.sortOrder);
  const after = Number.isInteger(sortNum) ? placementOf(sortNum, others) : others.length - 1;
  const prevTier = after >= 0 ? others[after] : null;
  const nextTier = others[after + 1] ?? null;

  const takenNames = new Set(others.map((t) => t.name.trim().toLowerCase()));
  const namePicks = NAME_PICKS.filter((x) => !takenNames.has(x.toLowerCase())).map((x) => ({
    value: x,
    label: x,
  }));

  const minNum = n(d.minDeposit);
  const maxPicks: Pick[] = [
    { value: "", label: "No limit" },
    ...(nextTier && nextTier.minDeposit > (minNum || 0)
      ? [
          {
            value: String(Math.round((nextTier.minDeposit - 0.01) * 100) / 100),
            label: `Just below ${nextTier.name}`,
          },
        ]
      : []),
    ...MAX_PICKS.filter((v) => !(minNum > 0) || v >= minNum).map(usdPick),
  ];

  const chosen = new Set(d.perks.map((p) => p.trim().toLowerCase()).filter(Boolean));
  const perkPicks = [
    ...(prevTier ? [`Everything in ${prevTier.name}`] : []),
    ...BASE_PERKS,
    ...others.flatMap((t) => t.perks),
    ...(d.isVip ? ["BTC / ETH deposits"] : []),
    ...(d.vipChat ? ["Urgent VIP chat"] : []),
  ]
    .filter((p) => !/^everything in /i.test(p) || p === `Everything in ${prevTier?.name}`)
    .filter((p, i, all) => all.findIndex((x) => x.toLowerCase() === p.toLowerCase()) === i)
    .filter((p) => !chosen.has(p.toLowerCase()))
    .filter((p) => PERK_NEEDS.every(([re, ok]) => !re.test(p) || ok(d)))
    .slice(0, 10);

  function addPerk(p: string) {
    setD((x) => {
      const empty = x.perks.findIndex((q) => !q.trim());
      if (empty >= 0) return { ...x, perks: x.perks.map((q, j) => (j === empty ? p : q)) };
      return x.perks.length < 8 ? { ...x, perks: [...x.perks, p] } : x;
    });
  }

  return (
    <div className="grid grid-cols-4 gap-x-4 md:grid-cols-12 md:gap-x-6">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="col-span-4 flex flex-col gap-12 md:col-span-7"
      >
        <Section index="A" title="Identity">
          <Field id={id("name")} label="Name" error={err("name")} className="sm:col-span-2">
            <Input
              id={id("name")}
              value={d.name}
              maxLength={60}
              onChange={(e) => set("name", e.target.value)}
              aria-invalid={!!err("name")}
            />
            {!tier ? (
              <Picks
                label="Name"
                options={namePicks}
                value={d.name}
                onPick={(v) => set("name", v)}
              />
            ) : null}
          </Field>
          <Field id={id("badge")} label="Badge" hint="Optional, e.g. Popular. Up to 30 characters.">
            <Input
              id={id("badge")}
              value={d.badge}
              maxLength={30}
              onChange={(e) => set("badge", e.target.value)}
            />
            <Picks
              label="Badge"
              options={BADGE_PICKS.map((x) => ({ value: x, label: x }))}
              value={d.badge}
              onPick={(v) => set("badge", v)}
              toggle
            />
          </Field>
          <Field
            id={id("place")}
            label="Position in the list"
            hint={
              customSort
                ? "Lower numbers are listed first."
                : `Listed ${after + 2} of ${others.length + 1} · position number ${d.sortOrder || "—"}`
            }
            error={err("sortOrder")}
          >
            {customSort ? (
              <Input
                id={id("place")}
                inputMode="numeric"
                value={d.sortOrder}
                onChange={(e) => set("sortOrder", e.target.value)}
                aria-invalid={!!err("sortOrder")}
              />
            ) : (
              <Select
                id={id("place")}
                value={String(after)}
                onChange={(e) => set("sortOrder", String(sortFor(Number(e.target.value), others)))}
              >
                <option value="-1">First in the list</option>
                {others.map((t, i) => (
                  <option key={t.id} value={String(i)}>
                    {i === others.length - 1 ? `Last, after ${t.name}` : `After ${t.name}`}
                  </option>
                ))}
              </Select>
            )}
            <button
              type="button"
              onClick={() => setCustomSort((v) => !v)}
              className="a-link self-start text-xs"
            >
              {customSort ? "Choose from the list instead" : "Set the number yourself"}
            </button>
          </Field>
          <Field
            id={id("desc")}
            label="Description"
            hint="Optional. One or two sentences shown on the tier card."
            className="sm:col-span-2"
          >
            <Textarea
              id={id("desc")}
              rows={2}
              maxLength={400}
              value={d.description}
              onChange={(e) => set("description", e.target.value)}
              className="min-h-20"
            />
          </Field>
        </Section>

        <Section index="B" title="Terms">
          <Field id={id("min")} label="Minimum deposit (USD)" error={err("minDeposit")}>
            <Input
              id={id("min")}
              inputMode="decimal"
              value={d.minDeposit}
              onChange={(e) => set("minDeposit", e.target.value)}
              aria-invalid={!!err("minDeposit")}
            />
            <Picks
              label="Minimum deposit"
              options={MIN_PICKS.map(usdPick)}
              value={d.minDeposit}
              onPick={(v) => set("minDeposit", v)}
              numeric
            />
          </Field>
          <Field
            id={id("max")}
            label="Maximum deposit (USD)"
            hint="Leave empty for no upper limit."
            error={err("maxDeposit")}
          >
            <Input
              id={id("max")}
              inputMode="decimal"
              value={d.maxDeposit}
              onChange={(e) => set("maxDeposit", e.target.value)}
              aria-invalid={!!err("maxDeposit")}
            />
            <Picks
              label="Maximum deposit"
              options={maxPicks}
              value={d.maxDeposit}
              onPick={(v) => set("maxDeposit", v)}
              numeric={d.maxDeposit.trim() !== ""}
            />
          </Field>
          <Field
            id={id("pct")}
            label="Target return per cycle (%)"
            hint="A target, never a promise. Up to 3 decimals."
            error={err("targetPct")}
          >
            <Input
              id={id("pct")}
              inputMode="decimal"
              value={d.targetPct}
              onChange={(e) => set("targetPct", e.target.value)}
              aria-invalid={!!err("targetPct")}
            />
            <Picks
              label="Target return"
              options={PCT_PICKS}
              value={d.targetPct}
              onPick={(v) => set("targetPct", v)}
              numeric
            />
          </Field>
          <Field id={id("cycle")} label="Cycle length (days)" error={err("cycleDays")}>
            <Input
              id={id("cycle")}
              inputMode="numeric"
              value={d.cycleDays}
              onChange={(e) => set("cycleDays", e.target.value)}
              aria-invalid={!!err("cycleDays")}
            />
            <Picks
              label="Cycle length"
              options={CYCLE_PICKS}
              value={d.cycleDays}
              onPick={(v) => set("cycleDays", v)}
              numeric
            />
          </Field>
          <Field
            id={id("notice")}
            label="Exit notice (days)"
            hint="Wait between a capital exit request and payout."
            error={err("exitNoticeDays")}
          >
            <Input
              id={id("notice")}
              inputMode="numeric"
              value={d.exitNoticeDays}
              onChange={(e) => set("exitNoticeDays", e.target.value)}
              aria-invalid={!!err("exitNoticeDays")}
            />
            <Picks
              label="Exit notice"
              options={NOTICE_PICKS}
              value={d.exitNoticeDays}
              onPick={(v) => set("exitNoticeDays", v)}
              numeric
            />
          </Field>
        </Section>

        <Section index="C" title="Deposits and service">
          <div className="sm:col-span-2">
            <Check
              checked={d.isVip}
              onChange={(v) =>
                setD((x) => ({
                  ...x,
                  isVip: v,
                  coins: v ? x.coins : x.coins.filter((c) => c === "USDT" || c === "USDC"),
                }))
              }
              note="VIP tiers may accept BTC and ETH, with a 30-minute rate lock."
            >
              VIP tier
            </Check>
          </div>
          <fieldset className="sm:col-span-2">
            <legend className="text-ink mb-2 text-sm font-medium">Accepted coins</legend>
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              {COINS.map((c) => {
                const volatile = c === "BTC" || c === "ETH";
                return (
                  <Check
                    key={c}
                    checked={d.coins.includes(c)}
                    disabled={volatile && !d.isVip}
                    onChange={(v) =>
                      set(
                        "coins",
                        v
                          ? COINS.filter((x) => x === c || d.coins.includes(x))
                          : d.coins.filter((x) => x !== c),
                      )
                    }
                  >
                    {c}
                  </Check>
                );
              })}
            </div>
            {err("coins") ? (
              <p role="alert" className="text-critical mt-2 text-xs">
                {err("coins")}
              </p>
            ) : !d.isVip ? (
              <p className="text-ink-3 mt-2 text-xs">BTC and ETH need a VIP tier.</p>
            ) : null}
          </fieldset>
          <div className="sm:col-span-2">
            <Check
              checked={d.vipChat}
              onChange={(v) => set("vipChat", v)}
              note="Investors on this tier can mark support tickets as urgent VIP chat."
            >
              VIP chat
            </Check>
          </div>
        </Section>

        <Section index="D" title="Perks">
          <ul className="flex flex-col gap-2 sm:col-span-2">
            {d.perks.map((p, i) => (
              <li key={i} className="flex gap-2">
                <label htmlFor={id(`perk-${i}`)} className="sr-only">
                  Perk {i + 1}
                </label>
                <Input
                  id={id(`perk-${i}`)}
                  value={p}
                  maxLength={80}
                  placeholder="e.g. Priority support queue"
                  onChange={(e) =>
                    set(
                      "perks",
                      d.perks.map((x, j) => (j === i ? e.target.value : x)),
                    )
                  }
                />
                <button
                  type="button"
                  aria-label={`Remove perk ${i + 1}`}
                  onClick={() =>
                    set("perks", d.perks.length > 1 ? d.perks.filter((_, j) => j !== i) : [""])
                  }
                  className="text-ink-2 hover:text-ink flex size-11 shrink-0 items-center justify-center rounded-xl border border-(--a-tint-border) hover:border-[#7c3aed]"
                >
                  <X aria-hidden className="size-4" />
                </button>
              </li>
            ))}
          </ul>
          {perkPicks.length && d.perks.filter((p) => p.trim()).length < 8 ? (
            <div className="sm:col-span-2">
              <p className="text-ink-3 text-xs">Tap to add</p>
              <div role="group" aria-label="Suggested perks" className="a-picks">
                {perkPicks.map((p) => (
                  <button key={p} type="button" onClick={() => addPerk(p)} className="a-pick">
                    <Plus aria-hidden className="size-3.5" />
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {d.perks.length < 8 ? (
            <button
              type="button"
              onClick={() => set("perks", [...d.perks, ""])}
              className="l-btn l-btn--quiet justify-self-start px-0"
            >
              <Plus aria-hidden className="size-4" />
              Add a perk
            </button>
          ) : (
            <p className="text-ink-3 text-xs">Eight perks at most.</p>
          )}
        </Section>

        <Section index="E" title="Visibility">
          <div
            role="radiogroup"
            aria-label="Visibility"
            className="flex flex-col gap-2 sm:col-span-2"
          >
            {VISIBILITY.map((v) => (
              <label
                key={v.value}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 text-sm transition-colors duration-150",
                  d.visibility === v.value
                    ? "border-[#7c3aed] bg-(image:--a-grad-soft)"
                    : "border-(--a-tint-border) bg-(--a-glass) hover:border-[#7c3aed]/50",
                )}
              >
                <input
                  type="radio"
                  name={id("vis")}
                  value={v.value}
                  checked={d.visibility === v.value}
                  onChange={() => set("visibility", v.value)}
                  className="mt-0.5 size-4 shrink-0 accent-[#7c3aed]"
                />
                <span>
                  <span className="text-ink font-medium">{v.label}</span>
                  <span className="text-ink-2 block text-xs">{v.note}</span>
                </span>
              </label>
            ))}
          </div>
          {hidingFromInvestors ? (
            <p className="text-ink-2 text-xs sm:col-span-2">
              The {tier!.stats.investors} investor{tier!.stats.investors === 1 ? "" : "s"} on this
              tier keep earning on their locked terms, but{" "}
              {d.visibility === "SOLD_OUT"
                ? "cannot top up while it is sold out."
                : "cannot see or top up the tier unless you grant them access."}
            </p>
          ) : null}
        </Section>

        <div className="border-ink flex flex-col gap-4 border-t-2 pt-5">
          {termsChanged && tier!.stats.investors > 0 ? (
            <Notice tone="wait" title="Existing investors keep their terms">
              {tier!.stats.investors} investor{tier!.stats.investors === 1 ? "" : "s"} on this tier
              stay on the terms they locked in. The new terms apply to deposits approved after you
              save
              {tier!.stats.pendingDeposits
                ? `, including the ${tier!.stats.pendingDeposits} waiting for review`
                : ""}
              .
            </Notice>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={pending}
              aria-busy={pending}
              className="l-btn l-btn--primary l-btn--lg disabled:opacity-50"
            >
              {pending ? <Spinner /> : null}
              {tier ? "Save changes" : "Create tier"}
            </button>
            {touched && Object.keys(errors).length ? (
              <p role="alert" className="text-critical text-sm">
                Fix the highlighted fields.
              </p>
            ) : null}
            {tier && !tier.stats.hasHistory ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="l-btn l-btn--quiet text-critical ml-auto"
              >
                Delete tier
              </button>
            ) : null}
          </div>
        </div>
      </form>

      <aside
        aria-label="Preview"
        className="col-span-4 mt-12 md:sticky md:top-24 md:col-span-4 md:col-start-9 md:mt-0 md:self-start"
      >
        <p className="text-ink-3 t-index mb-3">How investors see it</p>
        <Preview d={d} />
      </aside>

      {tier ? (
        <Modal
          open={confirmDelete}
          onClose={() => setConfirmDelete(false)}
          title={`Delete ${tier.name}?`}
          description="Nobody has deposited into this tier, so it can be removed completely. This cannot be undone."
          footer={
            <>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="l-btn l-btn--quiet"
              >
                Keep it
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  run(
                    () => deleteTier(tier.id),
                    () => router.push("/admin/packages"),
                  )
                }
                className="l-btn l-btn--primary bg-critical border-critical disabled:opacity-50"
              >
                {pending ? <Spinner /> : null}
                Delete tier
              </button>
            </>
          }
        >
          <p className="text-ink-2 text-sm">
            {tier.stats.invited
              ? `${tier.stats.invited} invite grant${tier.stats.invited === 1 ? "" : "s"} will be removed too.`
              : "No investor holds an invite to it."}
          </p>
        </Modal>
      ) : null}

      {created ? (
        <Modal
          open
          onClose={() => setCreated(null)}
          title="Tier created"
          description={`${created.name} was saved. ${CREATED_NOTE[created.visibility]}`}
          footer={
            <>
              <Link href={`/admin/packages/${created.id}`} className="l-btn l-btn--secondary">
                View {created.name}
              </Link>
              <button
                type="button"
                onClick={() => setCreated(null)}
                className="l-btn l-btn--primary"
              >
                <Plus aria-hidden className="size-4" />
                Create another
              </button>
            </>
          }
        >
          <p className="text-ink-2 flex items-start gap-3 text-sm leading-relaxed">
            <CheckCircle2 aria-hidden className="text-signal mt-0.5 size-5 shrink-0" />
            The form has been cleared, so you can set up the next tier straight away.
          </p>
        </Modal>
      ) : null}
    </div>
  );
}
