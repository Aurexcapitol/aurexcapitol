import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn, formatDate, formatUsd, shortHash } from "@/lib/utils";
import type { LandingData, LandingPackage, LandingPayout, LandingTestimonial } from "./data";
import { BrandMark } from "@/components/brand/brand-mark";

// Swiss grid: every section sits on the same 12 columns (4 on phones).
// Sections are numbered like a manual; each opens on a strong rule.

const RISK_DISCLOSURE =
  "All displayed figures represent variable target returns based on active trading cycles and are not guaranteed. Digital asset trading carries risk; past performance does not guarantee future results.";

export const CONTAINER = "mx-auto w-full max-w-[1248px] px-6";
const GRID = "grid grid-cols-4 gap-x-4 md:grid-cols-12 md:gap-x-6";

export function SectionHead({
  index,
  label,
  title,
  lede,
  id,
}: {
  index: string;
  label: string;
  title: string;
  lede?: string;
  id: string;
}) {
  return (
    <div className={cn(GRID, "border-rule-strong border-t pt-5")}>
      <p className="text-ink-3 t-index col-span-4 flex gap-3 md:col-span-3">
        <span className="text-ink">{index}</span>
        {label}
      </p>
      <div className="col-span-4 mt-8 md:col-span-8 md:mt-0">
        <h2 id={`${id}-title`} className="t-section text-ink">
          {title}
        </h2>
        {lede && <p className="text-ink-2 mt-5 max-w-[60ch] text-lg leading-relaxed">{lede}</p>}
      </div>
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
      className={cn("scroll-mt-16 py-20 md:py-32", className)}
    >
      <div className={CONTAINER}>{children}</div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Hero: the headline, and the illustrative figures set as a ledger.
// ---------------------------------------------------------------------------
const DAY = 18;
const CYCLE = 30;

export function Hero() {
  return (
    <section className="border-rule border-b">
      <div className={CONTAINER}>
        <div className={cn(GRID, "l-columns pt-14 pb-16 md:pt-24 md:pb-24")}>
          <div className="col-span-4 md:col-span-6">
            <p className="text-ink-3 t-index">Managed crypto profit-sharing</p>
            <h1 className="t-hero text-ink mt-8">
              Disciplined trading. <span className="text-ink-3">A ledger you can read.</span>
            </h1>
            <p className="text-ink-2 mt-8 max-w-[48ch] text-lg leading-relaxed">
              Lock principal into a 7- or 30-day active trading cycle. Profit accrues every day at
              00:00 UTC against a variable target, and unlocks to your withdrawable balance when the
              cycle completes.
            </p>
            <div className="mt-10 flex flex-wrap gap-3">
              <Link href="/signup" className="l-btn l-btn--primary l-btn--lg">
                Open an account
              </Link>
              <a href="#estimator" className="l-btn l-btn--secondary l-btn--lg">
                Estimate your target
              </a>
            </div>
            <p className="text-ink-3 mt-5 text-xs">
              Variable target returns, not guaranteed. Capital is at risk.
            </p>
          </div>

          <figure className="col-span-4 mt-14 md:col-span-5 md:col-start-8 md:mt-0">
            <div className="border-rule-strong bg-paper border">
              <div className="border-rule text-ink-3 t-index flex items-center justify-between border-b px-5 py-3.5">
                <span>Illustrative portfolio preview</span>
                <span aria-hidden>Day {DAY}</span>
              </div>
              <div>
                <dl className="border-rule grid grid-cols-2 border-b">
                  <div className="border-rule border-r px-5 py-5">
                    <dt className="text-ink-3 text-xs">Active locked principal</dt>
                    <dd className="text-ink mt-2 text-2xl font-medium tracking-[-0.02em]">
                      $5,000.00
                    </dd>
                  </div>
                  <div className="px-5 py-5">
                    <dt className="text-ink-3 text-xs">Status</dt>
                    <dd className="text-ink mt-2 flex items-start gap-2 text-sm font-medium">
                      <span className="bg-signal-mark mt-1.5 size-2 shrink-0" aria-hidden />
                      Active trading · 1.0x
                    </dd>
                  </div>
                </dl>
                <dl className="border-rule border-b px-5 pt-6 pb-7">
                  <dt className="text-ink-3 text-xs">Accrued cycle profit</dt>
                  <dd className="text-signal mt-3 text-[3.5rem] leading-none font-medium tracking-[-0.04em] md:text-[4.5rem]">
                    $450.00
                  </dd>
                </dl>
                <dl className="px-5 py-5">
                  <dt className="text-ink-3 flex justify-between text-xs">
                    <span>Cycle progress</span>
                    <span className="text-ink">
                      Day {DAY} / {CYCLE} active days
                    </span>
                  </dt>
                  <dd className="mt-3">
                    <div
                      className="day-cells"
                      role="img"
                      aria-label={`${DAY} of ${CYCLE} active days completed`}
                    >
                      {Array.from({ length: CYCLE }, (_, i) => (
                        <span key={i} data-on={i < DAY || undefined} />
                      ))}
                    </div>
                  </dd>
                </dl>
              </div>
            </div>
            <figcaption className="text-ink-3 mt-3 text-xs">
              Illustrative example: $5,000 at a 15% cycle target, day 18 of 30. Not a forecast.
            </figcaption>
          </figure>
        </div>

        <dl className={cn(GRID, "border-rule border-t")}>
          {[
            ["Accrual", "Daily at 00:00 UTC"],
            ["Payouts", "USDT · USDC"],
            ["Withdrawal SLA", "24–48 hours"],
          ].map(([k, v], i) => (
            <div
              key={k}
              className={cn(
                "col-span-4 py-5 md:py-6",
                i > 0 && "border-rule border-t md:border-t-0 md:border-l md:pl-6",
              )}
            >
              <dt className="text-ink-3 text-xs">{k}</dt>
              <dd className="text-ink mt-1.5 text-base font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 01 Strategy: three signature figures, then the full detail as tables.
// ---------------------------------------------------------------------------
const SIGNATURES = [
  { figure: "2%", caption: "Maximum account risk on any single position." },
  { figure: "3%", caption: "Daily drawdown at which trading halts for the day." },
  { figure: "60–70%", caption: "Of investor principal held offline in cold storage." },
];

const PILLARS: { title: string; facts: [string, string][] }[] = [
  {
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
        index="01"
        label="Strategy"
        title="How your capital is traded, limited and held."
        lede="Three disciplines govern every position. They are the reason targets can be paused, and why they are never promised."
      />

      <div className={cn(GRID, "mt-16 md:mt-24")}>
        {SIGNATURES.map((s, i) => (
          <div
            key={s.figure}
            className={cn(
              "col-span-4 py-8 md:py-0",
              i > 0 && "border-rule border-t md:border-t-0 md:border-l md:pl-6",
            )}
          >
            <p className="t-signature text-ink">{s.figure}</p>
            <p className="text-ink-2 mt-5 max-w-[28ch] text-base leading-relaxed">{s.caption}</p>
          </div>
        ))}
      </div>

      <div className={cn(GRID, "mt-16 md:mt-24")}>
        {PILLARS.map((p) => (
          <article
            key={p.title}
            className="border-rule-strong col-span-4 mt-10 border-t pt-5 md:mt-0"
          >
            <h3 className="text-ink text-lg font-medium tracking-[-0.01em]">{p.title}</h3>
            <dl className="mt-5">
              {p.facts.map(([k, v]) => (
                <div
                  key={k}
                  className="border-rule grid grid-cols-[5rem_minmax(0,1fr)] gap-4 border-t py-3.5"
                >
                  <dt className="text-ink text-sm font-medium">{k}</dt>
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
// 02 How it works: one timeline row.
// ---------------------------------------------------------------------------
const STEPS = [
  {
    mark: "Day 0",
    title: "Choose a tier and deposit",
    body: "Pick a tier that fits your amount and send USDT or USDC to the wallet shown. The deposit is verified on-chain by its transaction hash, then your principal is locked and the cycle starts.",
  },
  {
    mark: "Days 1 → N",
    title: "Profit accrues daily",
    body: "At 00:00 UTC each active trading day, that day's share of the cycle target is credited to your accrued balance. Every credit appears in your ledger.",
  },
  {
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
        index="02"
        label="How it works"
        title="Three steps, all visible in your ledger."
      />

      <ol className={cn(GRID, "mt-16 md:mt-24")}>
        {STEPS.map((s) => (
          <li key={s.title} className="border-ink col-span-4 mt-10 border-t-2 pt-5 md:mt-0">
            <p className="text-ink-3 t-index">{s.mark}</p>
            <h3 className="text-ink mt-6 text-2xl font-medium tracking-[-0.02em]">{s.title}</h3>
            <p className="text-ink-2 mt-3 text-base leading-relaxed">{s.body}</p>
          </li>
        ))}
      </ol>

      <div className={cn(GRID, "mt-16")}>
        <p className="text-ink-2 border-rule col-span-4 border-t pt-5 text-sm leading-relaxed md:col-span-8 md:col-start-4">
          <span className="text-ink font-medium">Capital exit. </span>
          Request your principal back from the dashboard. It is released after your tier&apos;s
          notice period, and you can cancel within 24 hours of asking.
        </p>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// 04 Tiers: one comparison table (stacked tables on phones).
// ---------------------------------------------------------------------------
type Row = { label: string; cell: (p: LandingPackage) => React.ReactNode };

const ROWS: Row[] = [
  {
    label: "Cycle target",
    cell: (p) => (
      <span className="text-ink text-4xl font-medium tracking-[-0.03em]">
        {p.targetReturnPct}%
        <span className="text-ink-3 ml-2 text-sm font-normal tracking-normal">variable</span>
      </span>
    ),
  },
  { label: "Cycle length", cell: (p) => `${p.cycleDays} active days` },
  {
    label: "Deposit",
    cell: (p) =>
      `${formatUsd(p.minDeposit)} – ${p.maxDeposit === null ? "no limit" : formatUsd(p.maxDeposit)}`,
  },
  { label: "Accepts", cell: (p) => p.allowedCoins.join(" · ") },
  { label: "Capital exit", cell: (p) => `${p.exitNoticeDays}-day notice` },
  {
    label: "Includes",
    cell: (p) =>
      p.perks.length ? (
        <ul className="grid gap-1">
          {p.perks.map((perk) => (
            <li key={perk}>{perk}</li>
          ))}
        </ul>
      ) : (
        <span className="text-ink-3">—</span>
      ),
  },
];

function TierStatus({ pkg }: { pkg: LandingPackage }) {
  if (pkg.soldOut) return <span className="text-caution t-index">Pool full</span>;
  if (pkg.badge || pkg.isVip)
    return <span className="text-ink-3 t-index">{pkg.badge ?? "VIP"}</span>;
  return null;
}

function TierAction({ pkg }: { pkg: LandingPackage }) {
  return pkg.soldOut ? (
    <span aria-disabled className="l-btn w-full">
      Closed to new entries
    </span>
  ) : (
    <Link
      href="/signup"
      className={cn("l-btn w-full", pkg.isVip ? "l-btn--primary" : "l-btn--secondary")}
    >
      Open an account
    </Link>
  );
}

export function Tiers({ packages }: { packages: LandingPackage[] }) {
  return (
    <Section id="tiers">
      <SectionHead
        id="tiers"
        index="04"
        label="Tiers"
        title="Pick the cycle that fits your capital."
        lede="Targets are per cycle and variable. Each tier states its deposit range, cycle length and capital-exit notice up front."
      />

      {packages.length === 0 ? (
        <p className="border-rule text-ink-2 mt-16 border-t pt-5 text-sm">
          Tiers are being finalised.
        </p>
      ) : (
        <>
          {/* md+: one comparison table */}
          <div className="mt-16 hidden overflow-x-auto md:mt-24 md:block">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">Investment tiers compared</caption>
              <thead>
                <tr className="border-ink border-t-2">
                  <td className="w-[22%] py-5" />
                  {packages.map((p) => (
                    <th key={p.id} scope="col" className="px-4 py-5 align-top font-normal">
                      <span className="text-ink block text-xl font-medium tracking-[-0.02em]">
                        {p.name}
                      </span>
                      <span className="mt-1.5 block min-h-4">
                        <TierStatus pkg={p} />
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={row.label} className="border-rule border-t">
                    <th scope="row" className="text-ink-3 py-4 pr-4 align-top text-xs font-normal">
                      {row.label}
                    </th>
                    {packages.map((p) => (
                      <td
                        key={p.id}
                        className={cn(
                          "text-ink px-4 py-4 align-top",
                          p.soldOut && "text-ink-3 [&_*]:text-ink-3",
                        )}
                      >
                        {row.cell(p)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="border-rule border-t">
                  <td />
                  {packages.map((p) => (
                    <td key={p.id} className="px-4 pt-6">
                      <TierAction pkg={p} />
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          {/* Phones: one stacked table per tier */}
          <ul className="mt-14 grid gap-12 md:hidden">
            {packages.map((p) => (
              <li key={p.id} className="border-ink border-t-2 pt-4">
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="text-ink text-xl font-medium tracking-[-0.02em]">{p.name}</h3>
                  <TierStatus pkg={p} />
                </div>
                <dl className="mt-4">
                  {ROWS.map((row) => (
                    <div
                      key={row.label}
                      className="border-rule grid grid-cols-[7rem_minmax(0,1fr)] gap-4 border-t py-3 text-sm"
                    >
                      <dt className="text-ink-3 text-xs">{row.label}</dt>
                      <dd className={cn("text-ink", p.soldOut && "text-ink-3 [&_*]:text-ink-3")}>
                        {row.cell(p)}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-5">
                  <TierAction pkg={p} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------------------
// 05 Recent payouts (real PAID withdrawals only; hidden when empty).
// ---------------------------------------------------------------------------
export function RecentPayouts({ payouts, index }: { payouts: LandingPayout[]; index: string }) {
  if (payouts.length === 0) return null;
  return (
    <Section id="payouts">
      <SectionHead
        id="payouts"
        index={index}
        label="Recent payouts"
        title="Completed withdrawals, verifiable on-chain."
        lede="Real, paid withdrawals only. Names are masked; each payout links to its transaction on the network explorer."
      />
      <table className="mt-16 w-full border-collapse text-left text-sm md:mt-24">
        <caption className="sr-only">Recent completed payouts</caption>
        <thead>
          <tr className="border-ink text-ink-3 border-t-2 text-xs">
            <th scope="col" className="py-4 pr-4 font-normal">
              Investor
            </th>
            <th scope="col" className="hidden py-4 pr-4 font-normal md:table-cell">
              Network
            </th>
            <th scope="col" className="hidden py-4 pr-4 font-normal md:table-cell">
              Paid
            </th>
            <th scope="col" className="py-4 pr-4 text-right font-normal">
              Amount
            </th>
            <th scope="col" className="py-4 text-right font-normal">
              Transaction
            </th>
          </tr>
        </thead>
        <tbody>
          {payouts.map((p) => (
            <tr key={p.id} className="border-rule border-t">
              <td className="text-ink py-4 pr-4">{p.displayName}</td>
              <td className="text-ink-2 hidden py-4 pr-4 md:table-cell">
                {p.coin} · {p.network}
              </td>
              <td className="text-ink-2 hidden py-4 pr-4 md:table-cell">{formatDate(p.paidAt)}</td>
              <td className="text-ink py-4 pr-4 text-right font-medium">
                {formatUsd(p.amountUsd)}
              </td>
              <td className="py-2 text-right">
                {p.explorerUrl ? (
                  <a
                    href={p.explorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="l-link text-ink-2 inline-flex min-h-11 items-center gap-1 font-mono text-xs"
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
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Testimonials (published, consented only; hidden when empty).
// ---------------------------------------------------------------------------
export function Testimonials({
  testimonials,
  index,
}: {
  testimonials: LandingTestimonial[];
  index: string;
}) {
  if (testimonials.length === 0) return null;
  return (
    <Section id="investors">
      <SectionHead id="investors" index={index} label="Investors" title="In their words." />
      <ul className={cn(GRID, "mt-16 md:mt-24")}>
        {testimonials.map((t) => (
          <li key={t.id} className="border-rule-strong col-span-4 mb-10 border-t pt-5">
            <blockquote className="text-ink text-xl leading-snug tracking-[-0.01em]">
              &ldquo;{t.body}&rdquo;
            </blockquote>
            <p className="text-ink-3 mt-5 text-sm">
              {t.author}
              {t.location && ` · ${t.location}`}
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// FAQ: every answer visible. Questions in columns 1–4, answers 5–12.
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

export function Faq({ index }: { index: string }) {
  return (
    <Section id="faq">
      <SectionHead id="faq" index={index} label="FAQ" title="Questions worth asking first." />
      <dl className="mt-16 md:mt-24">
        {FAQS.map(([q, a]) => (
          <div key={q} className={cn(GRID, "border-rule border-t py-6")}>
            <dt className="text-ink col-span-4 text-base font-medium">{q}</dt>
            <dd className="text-ink-2 col-span-4 mt-2 max-w-[64ch] text-base leading-relaxed md:col-span-7 md:col-start-6 md:mt-0">
              {a}
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

// ---------------------------------------------------------------------------
export function SiteFooter({ footer }: { footer: LandingData["footer"] }) {
  return (
    <footer className="border-ink border-t-2">
      <div className={cn(CONTAINER, GRID, "py-14")}>
        <div className="col-span-4 md:col-span-6">
          <p className="text-ink flex items-center gap-3 text-2xl font-medium tracking-[-0.02em]">
            <BrandMark className="size-8 shrink-0" />
            Aurex Capitol
          </p>
          <p className="text-ink-3 mt-2 text-sm">
            {footer.entity ?? "[Registered operating entity]"} ·{" "}
            {footer.jurisdiction ?? "[Jurisdiction]"}
          </p>
          <p className="text-ink-3 mt-8 max-w-[60ch] text-xs leading-relaxed">{RISK_DISCLOSURE}</p>
        </div>
        <div className="col-span-4 mt-10 md:col-span-3 md:mt-0">
          <p className="text-ink-3 t-index">Legal</p>
          <ul className="mt-4 grid gap-1 text-sm">
            {[
              ["/legal/terms", "Terms of Profit-Sharing"],
              ["/legal/risk", "Risk Disclosure"],
              ["/legal/privacy", "Privacy Policy"],
            ].map(([href, label]) => (
              <li key={href}>
                <Link className="l-link text-ink-2 inline-flex min-h-11 items-center" href={href}>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="col-span-4 mt-10 md:col-span-3 md:mt-0">
          <p className="text-ink-3 t-index">Contact</p>
          <a
            className="l-link text-ink-2 mt-4 inline-flex min-h-11 items-center text-sm"
            href={`mailto:${footer.supportEmail}`}
          >
            {footer.supportEmail}
          </a>
        </div>
      </div>
      <div className="border-rule border-t">
        <p className={cn(CONTAINER, "text-ink-3 py-6 text-xs")}>
          © {new Date().getFullYear()} Aurex Capitol
        </p>
      </div>
    </footer>
  );
}
