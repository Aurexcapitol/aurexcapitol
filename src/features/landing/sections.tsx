import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock3,
  Coins,
  DoorOpen,
  Gauge,
  Layers,
  LineChart,
  OctagonPause,
  ShieldCheck,
  Snowflake,
  Target,
  Timer,
  Vault,
  Wallet,
} from "lucide-react";
import { cn, formatDate, formatUsd, shortHash } from "@/lib/utils";
import type { LandingData, LandingPackage, LandingPayout, LandingTestimonial } from "./data";
import { HeroTilt } from "./hero-tilt";
import { Logo } from "./site-nav";

// Aurora (src/styles/aurora.css): glass cards over slow colour fields, one
// gradient for emphasis and calls to action. Every figure on this page is
// either a standing policy, illustrative and labelled so, or read from the
// database. Nothing is invented.

const RISK_DISCLOSURE =
  "All displayed figures represent variable target returns based on active trading cycles and are not guaranteed. Digital asset trading carries risk; past performance does not guarantee future results.";

export const CONTAINER = "mx-auto w-full max-w-[1200px] px-5 md:px-8";

export function SectionHead({
  label,
  title,
  lede,
  id,
  center,
}: {
  label: string;
  title: React.ReactNode;
  lede?: string;
  id: string;
  center?: boolean;
}) {
  return (
    <div className={cn("a-reveal max-w-3xl", center && "mx-auto text-center")}>
      <p className="a-chip">{label}</p>
      <h2 id={`${id}-title`} className="a-title text-ink mt-5">
        {title}
      </h2>
      {lede && (
        <p
          className={cn(
            "text-ink-2 mt-5 max-w-[56ch] text-lg leading-relaxed font-light",
            center && "mx-auto",
          )}
        >
          {lede}
        </p>
      )}
    </div>
  );
}

function Section({
  id,
  children,
  className,
}: {
  id?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={id && `${id}-title`}
      className={cn("scroll-mt-24 py-20 md:py-28", className)}
    >
      <div className={CONTAINER}>{children}</div>
    </section>
  );
}

/** Four slow colour fields behind the whole page. */
export function Ambient() {
  return (
    <div className="a-ambient" aria-hidden>
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hero: the headline, an illustrative preview card, and four standing facts.
// ---------------------------------------------------------------------------
const DAY = 18;
const CYCLE = 30;

const HERO_FACTS = [
  { icon: Clock3, label: "Daily accrual", value: "00:00 UTC", sub: "Every active day" },
  { icon: Coins, label: "Payouts in", value: "USDT · USDC", sub: "To your own wallet" },
  { icon: Vault, label: "Cold reserve", value: "60–70%", sub: "Held offline" },
  { icon: Timer, label: "Withdrawals", value: "24–48h", sub: "Sent within" },
];

// Illustrative accrual curve for the preview card (not data).
const PREVIEW_LINE =
  "M0 66 C28 62 46 58 68 50 C90 42 108 52 130 40 C152 28 166 31 186 21 C206 11 226 21 250 13 C262 9 271 7 280 5";

function cellColor(i: number) {
  return `color-mix(in oklch, #4169e1, #c026d3 ${Math.round((i / (DAY - 1)) * 100)}%)`;
}

export function Hero() {
  return (
    <section className="relative pt-28 pb-14 md:pt-36 md:pb-20 lg:pt-32">
      <div className={cn(CONTAINER, "grid items-center gap-14 lg:grid-cols-2 lg:gap-10")}>
        <div>
          <p className="a-label a-rise">Managed crypto profit-sharing</p>
          <h1 className="a-hero-title text-ink a-rise mt-7" data-d="1">
            Disciplined trading. <span className="a-grad-text">A ledger you can read.</span>
          </h1>
          <p
            className="text-ink-2 a-rise mt-7 max-w-[46ch] text-lg leading-relaxed font-light"
            data-d="2"
          >
            Lock principal into a 7- or 30-day active trading cycle. Profit accrues every day at
            00:00 UTC against a variable target, and unlocks to your withdrawable balance when the
            cycle completes.
          </p>
          <div className="a-rise mt-9 flex flex-wrap gap-3" data-d="3">
            <Link href="/signup" className="a-btn a-btn--primary a-btn--lg">
              Open an account
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <a href="#estimator" className="a-btn a-btn--ghost a-btn--lg">
              Estimate your target
            </a>
          </div>
          <p className="text-ink-3 a-rise mt-7 flex items-center gap-2 text-sm" data-d="4">
            <ShieldCheck className="size-4 shrink-0" aria-hidden />
            Variable target returns, not guaranteed. Capital is at risk.
          </p>
        </div>

        <figure className="a-rise m-0" data-d="2">
          <HeroTilt className="a-hero-visual">
            <div className="a-hero-main a-card a-glass-strong p-6 md:p-7">
              <div className="flex items-center justify-between gap-3">
                <p className="text-ink-3 text-xs font-medium tracking-[0.06em] uppercase">
                  Portfolio preview
                </p>
                <span className="a-chip px-2.5 py-1 text-[0.6875rem] tracking-[0.04em]">
                  Illustrative
                </span>
              </div>
              <p className="text-ink-3 mt-5 text-xs">Active locked principal</p>
              <p className="a-display text-ink num mt-1 text-[2.4rem] leading-none font-extrabold tracking-[-0.03em]">
                $5,000.00
              </p>
              <p className="text-signal mt-2 text-sm font-medium">
                +$450.00 accrued · Active at 1.0x
              </p>

              <svg
                viewBox="0 0 280 80"
                className="mt-5 h-20 w-full"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden
              >
                <defs>
                  <linearGradient id="hero-line" x1="0" x2="1" y1="0" y2="0">
                    <stop offset="0%" stopColor="#4169e1" />
                    <stop offset="55%" stopColor="#7c3aed" />
                    <stop offset="100%" stopColor="#e040fb" />
                  </linearGradient>
                  <linearGradient id="hero-area" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#7c3aed" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={`${PREVIEW_LINE} L280 80 L0 80Z`} fill="url(#hero-area)" />
                <path
                  d={PREVIEW_LINE}
                  className="a-draw"
                  stroke="url(#hero-line)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>

              <div className="mt-5">
                <p className="text-ink-3 flex justify-between text-xs">
                  <span>Cycle progress</span>
                  <span className="text-ink font-medium">
                    Day {DAY} / {CYCLE} active days
                  </span>
                </p>
                <div
                  className="a-cells mt-2.5"
                  role="img"
                  aria-label={`${DAY} of ${CYCLE} active days completed`}
                >
                  {Array.from({ length: CYCLE }, (_, i) => (
                    <span
                      key={i}
                      data-on={i < DAY || undefined}
                      style={i < DAY ? ({ "--c": cellColor(i) } as React.CSSProperties) : undefined}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-(--a-hairline) bg-(image:--a-grad-soft) p-3">
                  <p className="text-ink-3 text-[0.6875rem]">Cycle target</p>
                  <p className="a-display text-ink mt-1 text-lg font-bold">15%</p>
                </div>
                <div className="rounded-xl border border-(--a-hairline) bg-(image:--a-grad-soft) p-3">
                  <p className="text-ink-3 text-[0.6875rem]">Accrued profit</p>
                  <p className="a-display text-signal mt-1 text-lg font-bold">$450.00</p>
                </div>
              </div>
            </div>

            {HERO_FACTS.map((f, i) => (
              <div key={f.label} className="a-metric a-glass" data-slot={i + 1}>
                <span className="a-icon a-icon--sm">
                  <f.icon className="size-[18px]" aria-hidden />
                </span>
                <p className="text-ink-3 mt-2.5 text-[0.6875rem]">{f.label}</p>
                <p className="a-display text-ink text-lg leading-tight font-bold">{f.value}</p>
                <p className="text-ink-3 mt-0.5 text-[0.6875rem]">{f.sub}</p>
              </div>
            ))}
          </HeroTilt>
          <figcaption className="text-ink-3 mt-4 text-center text-xs lg:mt-8">
            Illustrative example: $5,000 at a 15% cycle target, day 18 of 30. Not a forecast.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Marquee: standing policies, not prices.
// ---------------------------------------------------------------------------
const STANDING = [
  "Daily accrual at 00:00 UTC",
  "Max 2% account risk per position",
  "3% daily drawdown halt",
  "60–70% of principal in cold storage",
  "Every deposit verified on-chain",
  "Payouts in USDT · USDC",
  "Withdrawals sent within 24–48 hours",
  "Paused days never count toward a cycle",
];

export function Marquee() {
  const row = (hidden?: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {STANDING.map((s) => (
        <li
          key={s}
          className="text-ink-2 flex items-center gap-3 px-6 text-sm font-medium whitespace-nowrap"
        >
          <span className="size-1.5 rounded-full bg-(image:--a-grad)" aria-hidden />
          {s}
        </li>
      ))}
    </ul>
  );
  return (
    <div className="border-y border-(--a-hairline) bg-(--a-glass) py-5 backdrop-blur-md">
      <div className="a-marquee">
        <div className="a-marquee-track">
          {row()}
          {row(true)}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Strategy: three signature figures, then the full detail per discipline.
// ---------------------------------------------------------------------------
const SIGNATURES = [
  { icon: Target, figure: "2%", caption: "Maximum account risk on any single position." },
  {
    icon: OctagonPause,
    figure: "3%",
    caption: "Daily drawdown at which trading halts for the day.",
  },
  {
    icon: Snowflake,
    figure: "60–70%",
    caption: "Of investor principal held offline in cold storage.",
  },
];

const PILLARS: { icon: typeof Target; title: string; facts: [string, string][] }[] = [
  {
    icon: LineChart,
    title: "Trading methodology",
    facts: [
      [
        "Markets",
        "BTC, ETH and top-10 large-cap digital assets against USDT/USDC on Tier-1 spot and derivatives venues.",
      ],
      ["Intraday", "Liquidity and momentum execution on the 15m – 1H charts."],
      [
        "Swing",
        "Multi-day trend positioning on the 4H – 1D charts, aligned with 7- and 30-day cycles.",
      ],
    ],
  },
  {
    icon: Gauge,
    title: "Risk controls",
    facts: [
      ["1–2%", "Maximum account risk per position, measured to invalidation."],
      [
        "3–5x",
        "Leverage ceiling, with exchange-side stop-losses and a minimum 1:2 risk-to-reward.",
      ],
      ["3%", "Daily drawdown halt. Trading stops for the day when it is reached."],
      [
        "Pause",
        "In extreme volatility or low-probability chop, exposure rotates into stablecoins and daily accrual pauses until clean setups return. Paused days do not count toward your cycle.",
      ],
    ],
  },
  {
    icon: Layers,
    title: "Segregated custody",
    facts: [
      [
        "60–70%",
        "Offline cold reserve in hardware wallets, isolated from exchange counterparty risk.",
      ],
      [
        "20–30%",
        "Active trading margin on Tier-1 exchanges, behind hardware 2FA, IP-whitelisted API keys and withdrawal locks.",
      ],
      [
        "10%",
        "Payout liquidity buffer in USDT/USDC (TRC-20 / BEP-20) to meet withdrawals within the 24–48 hour SLA without closing open trades.",
      ],
    ],
  },
];

export function Strategy() {
  return (
    <Section id="strategy">
      <SectionHead
        id="strategy"
        center
        label="Strategy"
        title={
          <>
            How your capital is traded, <span className="a-grad-text">limited and held.</span>
          </>
        }
        lede="Three disciplines govern every position. They are the reason targets can be paused, and why they are never promised."
      />

      <div className="mt-14 grid gap-5 md:mt-20 md:grid-cols-3">
        {SIGNATURES.map((s) => (
          <div key={s.figure} className="a-card a-glass a-lift a-reveal p-7 md:p-8">
            <span className="a-icon">
              <s.icon className="size-5" aria-hidden />
            </span>
            <p className="a-display a-grad-text mt-6 text-[3.25rem] leading-none font-extrabold tracking-[-0.04em] whitespace-nowrap md:text-[clamp(2.75rem,4.4vw,3.75rem)]">
              {s.figure}
            </p>
            <p className="text-ink-2 mt-4 max-w-[30ch] text-base leading-relaxed">{s.caption}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        {PILLARS.map((p) => (
          <article key={p.title} className="a-card a-glass a-reveal p-7 md:p-8">
            <div className="flex items-center gap-3">
              <span className="a-icon a-icon--sm">
                <p.icon className="size-[18px]" aria-hidden />
              </span>
              <h3 className="a-display text-ink text-lg font-bold">{p.title}</h3>
            </div>
            <dl className="mt-5">
              {p.facts.map(([k, v]) => (
                <div
                  key={k}
                  className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-4 border-t border-(--a-hairline) py-3.5"
                >
                  <dt className="text-ink text-sm font-semibold">{k}</dt>
                  <dd className="text-ink-2 text-sm leading-relaxed">{v}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// How it works: three steps on one line.
// ---------------------------------------------------------------------------
const STEPS = [
  {
    icon: Wallet,
    mark: "Day 0",
    title: "Choose a tier and deposit",
    body: "Pick a tier that fits your amount and send USDT or USDC to the wallet shown. The deposit is verified on-chain by its transaction hash, then your principal is locked and the cycle starts.",
  },
  {
    icon: LineChart,
    mark: "Days 1 → N",
    title: "Profit accrues daily",
    body: "At 00:00 UTC each active trading day, that day's share of the cycle target is credited to your accrued balance. Every credit appears in your ledger.",
  },
  {
    icon: ArrowUpRight,
    mark: "Day N",
    title: "Unlock and withdraw",
    body: "When the cycle completes, accrued profit moves to your withdrawable balance and principal rolls into the next cycle. Withdraw to your own wallet; payouts are sent within 24–48 hours.",
  },
];

export function HowItWorks() {
  return (
    <Section id="how-it-works">
      <SectionHead
        id="how-it-works"
        label="How it works"
        title={
          <>
            Three steps, <span className="a-grad-text">all visible in your ledger.</span>
          </>
        }
      />

      <ol className="relative mt-14 grid gap-5 md:mt-20 md:grid-cols-3">
        {/* The thread between the steps */}
        <span
          className="absolute top-[3.25rem] right-[16%] left-[16%] hidden h-px bg-linear-to-r from-transparent via-(--a-tint-border) to-transparent md:block"
          aria-hidden
        />
        {STEPS.map((s, i) => (
          <li key={s.title} className="a-card a-glass a-lift a-reveal p-7 md:p-8">
            <div className="flex items-center justify-between">
              <span className="a-display flex size-12 items-center justify-center rounded-2xl bg-(image:--a-grad) text-base font-bold text-white shadow-(--a-glow)">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="a-chip">{s.mark}</span>
            </div>
            <h3 className="a-display text-ink mt-7 text-2xl font-bold tracking-[-0.02em]">
              {s.title}
            </h3>
            <p className="text-ink-2 mt-3 text-base leading-relaxed">{s.body}</p>
          </li>
        ))}
      </ol>

      <div className="a-card a-glass a-reveal mt-5 flex flex-col gap-4 rounded-[20px] p-6 sm:flex-row sm:items-center">
        <span className="a-icon a-icon--sm">
          <DoorOpen className="size-[18px]" aria-hidden />
        </span>
        <p className="text-ink-2 text-sm leading-relaxed">
          <span className="text-ink font-semibold">Capital exit. </span>
          Request your principal back from the dashboard. It is released after your tier&apos;s
          notice period, and you can cancel within 24 hours of asking.
        </p>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Tiers: one glass card per tier, straight from the packages table.
// ---------------------------------------------------------------------------
function TierCard({ pkg }: { pkg: LandingPackage }) {
  const featured = !pkg.soldOut && (pkg.isVip || Boolean(pkg.badge));
  const tag = pkg.soldOut ? "Pool full" : (pkg.badge ?? (pkg.isVip ? "VIP" : null));
  const range = `${formatUsd(pkg.minDeposit)} – ${pkg.maxDeposit === null ? "no limit" : formatUsd(pkg.maxDeposit)}`;
  const features = [
    `${pkg.cycleDays} active-day cycle`,
    `Accepts ${pkg.allowedCoins.join(" · ")}`,
    `${pkg.exitNoticeDays}-day capital-exit notice`,
    ...pkg.perks,
  ];

  return (
    <li
      className={cn(
        "a-card a-lift a-reveal flex flex-col p-7",
        featured ? "a-glass-strong border-(--a-tint-border)!" : "a-glass",
        pkg.soldOut && "opacity-75",
      )}
    >
      <div className="flex min-h-7 items-start justify-between gap-3">
        <h3 className="a-display text-ink text-xl font-bold">{pkg.name}</h3>
        {tag && (
          <span
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-[0.625rem] font-bold tracking-[0.06em] whitespace-nowrap uppercase",
              pkg.soldOut ? "text-caution border border-current" : "bg-(image:--a-grad) text-white",
            )}
          >
            {tag}
          </span>
        )}
      </div>

      <p
        className={cn(
          "a-display mt-5 text-[3.25rem] leading-none font-extrabold tracking-[-0.04em]",
          pkg.soldOut ? "text-ink-3" : "a-grad-text",
        )}
      >
        {pkg.targetReturnPct}%
      </p>
      <p className="text-ink-3 mt-2 text-sm">per cycle · variable target</p>

      <hr className="a-divider my-6" />

      <p className="text-ink-3 text-[0.6875rem] font-medium tracking-[0.06em] uppercase">
        Deposit range
      </p>
      <p className="text-ink num mt-1.5 text-[0.9375rem] font-semibold">{range}</p>

      <ul className="mt-5 mb-7 grid gap-0.5">
        {features.map((f) => (
          <li
            key={f}
            className="text-ink-2 flex items-center gap-3 border-b border-(--a-hairline) py-2.5 text-sm last:border-b-0"
          >
            <span className="a-check">
              <Check className="size-3" strokeWidth={2.5} aria-hidden />
            </span>
            {f}
          </li>
        ))}
      </ul>

      <div className="mt-auto">
        {pkg.soldOut ? (
          <span aria-disabled className="a-btn w-full">
            Closed to new entries
          </span>
        ) : (
          <Link
            href="/signup"
            className={cn("a-btn w-full", featured ? "a-btn--primary" : "a-btn--ghost")}
          >
            Open an account
          </Link>
        )}
      </div>
    </li>
  );
}

export function Tiers({ packages }: { packages: LandingPackage[] }) {
  return (
    <Section id="tiers">
      <SectionHead
        id="tiers"
        center
        label="Tiers"
        title={
          <>
            Pick the cycle that <span className="a-grad-text">fits your capital.</span>
          </>
        }
        lede="Targets are per cycle and variable. Each tier states its deposit range, cycle length and capital-exit notice up front."
      />

      {packages.length === 0 ? (
        <p className="a-card a-glass text-ink-2 mt-14 rounded-[20px] p-6 text-center text-sm">
          Tiers are being finalised.
        </p>
      ) : (
        <ul className="mt-14 grid gap-5 sm:grid-cols-2 md:mt-20 xl:grid-cols-[repeat(auto-fit,minmax(250px,1fr))]">
          {packages.map((p) => (
            <TierCard key={p.id} pkg={p} />
          ))}
        </ul>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Recent payouts (real PAID withdrawals only; hidden when empty).
// ---------------------------------------------------------------------------
export function RecentPayouts({ payouts }: { payouts: LandingPayout[] }) {
  if (payouts.length === 0) return null;
  return (
    <Section id="payouts">
      <SectionHead
        id="payouts"
        label="Recent payouts"
        title={
          <>
            Completed withdrawals, <span className="a-grad-text">verifiable on-chain.</span>
          </>
        }
        lede="Real, paid withdrawals only. Names are masked; each payout links to its transaction on the network explorer."
      />
      <div className="a-card a-glass a-reveal mt-14 px-2 py-2 md:mt-20 md:px-4">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Recent completed payouts</caption>
          <thead>
            <tr className="text-ink-3 text-xs">
              <th scope="col" className="px-4 py-4 font-medium">
                Investor
              </th>
              <th scope="col" className="hidden px-4 py-4 font-medium md:table-cell">
                Network
              </th>
              <th scope="col" className="hidden px-4 py-4 font-medium md:table-cell">
                Paid
              </th>
              <th scope="col" className="px-4 py-4 text-right font-medium">
                Amount
              </th>
              <th scope="col" className="px-4 py-4 text-right font-medium">
                Transaction
              </th>
            </tr>
          </thead>
          <tbody>
            {payouts.map((p) => (
              <tr key={p.id} className="border-t border-(--a-hairline)">
                <td className="text-ink px-4 py-4">
                  <span className="flex items-center gap-3">
                    <span
                      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-(image:--a-grad) text-xs font-semibold text-white"
                      aria-hidden
                    >
                      {p.displayName.charAt(0).toUpperCase()}
                    </span>
                    {p.displayName}
                  </span>
                </td>
                <td className="text-ink-2 hidden px-4 py-4 md:table-cell">
                  {p.coin} · {p.network}
                </td>
                <td className="text-ink-2 hidden px-4 py-4 md:table-cell">
                  {formatDate(p.paidAt)}
                </td>
                <td className="text-signal num px-4 py-4 text-right font-semibold">
                  {formatUsd(p.amountUsd)}
                </td>
                <td className="px-4 py-2 text-right">
                  {p.explorerUrl ? (
                    <a
                      href={p.explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="a-link text-ink-2 inline-flex min-h-11 items-center gap-1 font-mono text-xs"
                    >
                      {shortHash(p.txid)}
                      <ArrowUpRight className="size-3.5" aria-hidden />
                      <span className="sr-only">
                        View transaction on explorer (opens in a new tab)
                      </span>
                    </a>
                  ) : (
                    <span className="text-ink-3 font-mono text-xs">{shortHash(p.txid)}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Testimonials (published, consented only; hidden when empty).
// ---------------------------------------------------------------------------
export function Testimonials({ testimonials }: { testimonials: LandingTestimonial[] }) {
  if (testimonials.length === 0) return null;
  return (
    <Section id="investors">
      <SectionHead
        id="investors"
        center
        label="Investors"
        title={
          <>
            In their <span className="a-grad-text">words.</span>
          </>
        }
      />
      <ul className="mt-14 grid gap-5 md:mt-20 md:grid-cols-2 lg:grid-cols-3">
        {testimonials.map((t) => (
          <li
            key={t.id}
            className="a-card a-glass a-lift a-quote a-reveal flex flex-col p-7 md:p-8"
          >
            <blockquote className="text-ink-2 flex-1 text-base leading-relaxed">
              &ldquo;{t.body}&rdquo;
            </blockquote>
            <div className="mt-6 flex items-center gap-3">
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-(image:--a-grad) text-sm font-bold text-white"
                aria-hidden
              >
                {t.author.charAt(0).toUpperCase()}
              </span>
              <p className="text-sm">
                <span className="text-ink block font-semibold">{t.author}</span>
                {t.location && <span className="text-ink-3 block text-xs">{t.location}</span>}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// FAQ: every answer visible.
// ---------------------------------------------------------------------------
const FAQS: [string, string][] = [
  [
    "Are returns guaranteed?",
    "No. Each tier has a variable target return per cycle. Profit is credited daily against that target, but trading can be paused and targets are not promises. Digital asset trading carries risk, including loss of capital.",
  ],
  [
    "What is an active trading day?",
    "A day on which the desk is trading. Profit is credited for each active day at 00:00 UTC. During a market pause, accrual stops and the day does not count toward your cycle, so the cycle simply finishes later.",
  ],
  [
    "When can I withdraw profit?",
    "Profit accrues during the cycle and unlocks to your withdrawable balance when the cycle completes. You can then withdraw it to your own wallet once your identity is verified; payouts are sent within 24–48 hours.",
  ],
  [
    "How do I get my principal back?",
    "Request a capital exit from your dashboard. Your principal is released after your tier's notice period, and the request can be cancelled within 24 hours.",
  ],
  [
    "Which coins can I use?",
    "USDT and USDC on every tier. VIP tiers can also accept BTC and ETH. Withdrawals are paid in stablecoins, and the network fee is shown before you confirm.",
  ],
  [
    "How are deposits verified?",
    "Every deposit is matched to its on-chain transaction hash before your principal is locked. A transaction hash can only be used once.",
  ],
];

export function Faq() {
  return (
    <Section id="faq">
      <SectionHead
        id="faq"
        center
        label="FAQ"
        title={
          <>
            Questions worth <span className="a-grad-text">asking first.</span>
          </>
        }
      />
      <dl className="mt-14 grid gap-4 md:mt-20 md:grid-cols-2">
        {FAQS.map(([q, a]) => (
          <div key={q} className="a-card a-glass a-reveal rounded-[20px] p-6 md:p-7">
            <dt className="a-display text-ink text-lg font-bold">{q}</dt>
            <dd className="text-ink-2 mt-3 text-[0.9375rem] leading-relaxed">{a}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Closing call to action.
// ---------------------------------------------------------------------------
export function ClosingCta() {
  return (
    <section className="py-20 md:py-28">
      <div className={CONTAINER}>
        <div className="a-card a-reveal relative rounded-[40px] border border-(--a-tint-border) bg-(image:--a-grad-soft) px-6 py-16 text-center shadow-(--a-shadow-lg) backdrop-blur-xl md:px-16 md:py-20">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_15%_50%,rgb(65_105_225/0.14),transparent_60%),radial-gradient(ellipse_at_85%_50%,rgb(224_64_251/0.12),transparent_60%)]"
            aria-hidden
          />
          <h2 className="a-title text-ink relative">
            Start your first <span className="a-grad-text">cycle.</span>
          </h2>
          <p className="text-ink-2 relative mx-auto mt-5 max-w-[52ch] text-lg leading-relaxed font-light">
            Open an account, choose a tier and fund it in USDT or USDC. Every credit, unlock and
            payout lands in a ledger you can read.
          </p>
          <div className="relative mt-10 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className="a-btn a-btn--primary a-btn--lg">
              Open an account
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <a href="#estimator" className="a-btn a-btn--ghost a-btn--lg">
              Estimate your target
            </a>
          </div>
          <p className="text-ink-3 relative mt-6 text-xs">
            Variable target returns, not guaranteed. Capital is at risk.
          </p>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
export function SiteFooter({ footer }: { footer: LandingData["footer"] }) {
  return (
    <footer className="border-t border-(--a-hairline) bg-(--a-glass) backdrop-blur-md">
      <div className={cn(CONTAINER, "grid gap-10 py-14 md:grid-cols-12")}>
        <div className="md:col-span-6">
          <Logo className="flex items-center gap-2.5" />
          <p className="text-ink-3 mt-3 text-sm">
            {footer.entity ?? "[Registered operating entity]"} ·{" "}
            {footer.jurisdiction ?? "[Jurisdiction]"}
          </p>
          <p className="text-ink-3 mt-6 max-w-[60ch] text-xs leading-relaxed">{RISK_DISCLOSURE}</p>
        </div>
        <div className="md:col-span-3">
          <p className="text-ink-3 text-xs font-semibold tracking-[0.06em] uppercase">Legal</p>
          <ul className="mt-3 grid text-sm">
            {[
              ["/legal/terms", "Terms of Profit-Sharing"],
              ["/legal/risk", "Risk Disclosure"],
              ["/legal/privacy", "Privacy Policy"],
            ].map(([href, label]) => (
              <li key={href}>
                <Link className="a-link text-ink-2 inline-flex min-h-11 items-center" href={href}>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="md:col-span-3">
          <p className="text-ink-3 text-xs font-semibold tracking-[0.06em] uppercase">Contact</p>
          <a
            className="a-link text-ink-2 mt-3 inline-flex min-h-11 items-center text-sm"
            href={`mailto:${footer.supportEmail}`}
          >
            {footer.supportEmail}
          </a>
        </div>
      </div>
      <div className="border-t border-(--a-hairline)">
        <p className={cn(CONTAINER, "text-ink-3 py-6 text-xs")}>
          © {new Date().getFullYear()} Aurex Capitol · Invest responsibly.
        </p>
      </div>
    </footer>
  );
}
