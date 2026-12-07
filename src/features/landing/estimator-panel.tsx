"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { cn, formatUsd } from "@/lib/utils";
import { AccrualChart } from "./accrual-chart";
import {
  SLIDER_MAX,
  SLIDER_MIN,
  amountToSlider,
  clampToTier,
  projectReturns,
  sliderToAmount,
  tierForAmount,
  type EstimatorPackage,
} from "./estimator";

// Target Profit Estimator: one glass panel, controls on the left and results
// on the right. Figures update instantly while dragging (they track the
// thumb 1:1 and are never tweened).

const QUICK = [1_000, 5_000, 10_000, 25_000];

export function EstimatorPanel({ packages }: { packages: EstimatorPackage[] }) {
  const open = packages.filter((p) => !p.soldOut);
  const [amount, setAmount] = useState(5_000);
  const [draft, setDraft] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const amountId = useId();
  const tierId = useId();
  const hintId = useId();

  const pinned = open.find((p) => p.id === pinnedId);
  const tier = pinned ?? tierForAmount(amount, open) ?? open[0];
  const principal = tier ? clampToTier(amount, tier) : amount;
  const outOfRange = tier ? principal !== amount : false;
  const projection = tier ? projectReturns(principal, tier) : null;

  if (!tier || !projection) {
    return (
      <p className="a-card a-glass text-ink-2 rounded-[20px] p-6 text-center text-sm">
        Investment tiers are being finalised. The estimator will appear here once tiers are
        published.
      </p>
    );
  }

  const fill = `${(amountToSlider(amount) * 100).toFixed(2)}%`;
  const range = `${formatUsd(tier.minDeposit)} – ${tier.maxDeposit === null ? "no upper limit" : formatUsd(tier.maxDeposit)}`;

  function commitDraft() {
    if (draft === null) return;
    const n = Number(draft.replace(/[^0-9.]/g, ""));
    if (Number.isFinite(n) && n > 0) setAmount(Math.round(Math.min(n, 10_000_000) * 100) / 100);
    setDraft(null);
  }

  return (
    <div className="a-card a-glass-strong a-reveal grid grid-cols-[minmax(0,1fr)] gap-10 p-6 md:p-10 lg:grid-cols-12 lg:gap-12">
      {/* Controls */}
      <div className="min-w-0 lg:col-span-5">
        <label
          htmlFor={amountId}
          className="text-ink-3 text-xs font-medium tracking-[0.06em] uppercase"
        >
          Investment amount
        </label>
        <div className="mt-3 flex items-baseline gap-1">
          <span className="a-display text-ink-3 text-3xl font-bold">$</span>
          <input
            id={amountId}
            inputMode="decimal"
            autoComplete="off"
            aria-describedby={hintId}
            className="a-display text-ink w-full min-w-0 rounded-lg bg-transparent text-[3.25rem] leading-none font-extrabold tracking-[-0.04em] outline-none focus-visible:outline-2 focus-visible:outline-offset-4"
            value={draft ?? amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}
            onFocus={(e) => {
              setDraft(String(amount));
              requestAnimationFrame(() => e.target.select());
            }}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
          />
        </div>

        <input
          type="range"
          aria-label="Investment amount slider"
          aria-valuetext={formatUsd(amount)}
          min={0}
          max={1000}
          step={1}
          value={Math.round(amountToSlider(amount) * 1000)}
          onChange={(e) => {
            setDraft(null);
            setAmount(sliderToAmount(Number(e.target.value) / 1000));
          }}
          className="a-range mt-6"
          style={{ ["--fill" as string]: fill }}
        />
        <div className="text-ink-3 flex justify-between text-xs">
          <span>{formatUsd(SLIDER_MIN)}</span>
          <span>{formatUsd(SLIDER_MAX)}+</span>
        </div>

        <div className="mt-6 grid grid-cols-4 gap-2" role="group" aria-label="Quick amounts">
          {QUICK.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setDraft(null);
                setAmount(q);
              }}
              aria-pressed={amount === q}
              className={cn("a-btn px-0 text-sm", amount === q ? "a-btn--primary" : "a-btn--ghost")}
            >
              ${q / 1000}k
            </button>
          ))}
        </div>

        <label
          htmlFor={tierId}
          className="text-ink-3 mt-8 block text-xs font-medium tracking-[0.06em] uppercase"
        >
          Tier
        </label>
        <select
          id={tierId}
          value={pinnedId ?? "auto"}
          onChange={(e) => {
            const id = e.target.value === "auto" ? null : e.target.value;
            setPinnedId(id);
            const next = open.find((p) => p.id === id);
            if (next) setAmount((a) => clampToTier(a, next));
          }}
          className="a-select mt-2"
        >
          <option value="auto">Match my amount ({tier.name})</option>
          {open.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.targetReturnPct}% / {p.cycleDays} active days
            </option>
          ))}
        </select>
        <p id={hintId} className="text-ink-3 mt-3 text-xs leading-relaxed">
          {tier.name}: {range} · {tier.cycleDays} active trading days · {tier.targetReturnPct}%
          variable cycle target
          {outOfRange && (
            <span className="text-caution mt-1 block">
              Projected at {formatUsd(principal)}, the nearest amount this tier accepts.
            </span>
          )}
        </p>
      </div>

      {/* Results */}
      <div className="min-w-0 lg:col-span-7">
        <dl className="grid gap-3 sm:grid-cols-3">
          <Stat
            label="Projected per cycle"
            value={formatUsd(projection.cycle)}
            note={`after ${tier.cycleDays} active days`}
            lead
          />
          <Stat label="Projected daily" value={formatUsd(projection.daily)} note="per active day" />
          <Stat
            label="Est. annualized"
            value={`${projection.annualizedPct.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`}
            note="simple, not compounded"
          />
        </dl>

        <div className="mt-6 rounded-2xl border border-(--a-hairline) bg-(--a-glass) p-4 md:p-5">
          <AccrualChart
            principal={principal}
            cumulative={projection.cumulative}
            cycleDays={tier.cycleDays}
          />
        </div>

        <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-ink-3 max-w-[52ch] text-xs leading-relaxed">
            Projection reflects the baseline daily target rate (1.0x) across active trading days.
            Targets are variable and not guaranteed; days when trading is paused earn nothing and do
            not count toward the cycle.
          </p>
          <Link href="/signup" className="a-btn a-btn--primary shrink-0">
            Open an account
          </Link>
        </div>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  note,
  lead,
}: {
  label: string;
  value: string;
  note: string;
  lead?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-4",
        lead
          ? "border-(--a-tint-border) bg-(image:--a-grad-soft)"
          : "border-(--a-hairline) bg-(--a-glass)",
      )}
    >
      <dt className="text-ink-3 text-xs">{label}</dt>
      <dd className="mt-2">
        <span
          className={cn(
            "a-display num block font-extrabold tracking-[-0.03em]",
            lead ? "text-signal text-3xl" : "text-ink text-2xl",
          )}
        >
          {value}
        </span>
        <span className="text-ink-3 mt-1 block text-xs">{note}</span>
      </dd>
    </div>
  );
}
