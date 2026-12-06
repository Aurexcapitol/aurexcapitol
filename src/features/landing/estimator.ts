/**
 * Target profit projection for the landing-page estimator.
 *
 * Mirrors the daily engine (spec 3.2) exactly:
 *   daily_profit = ROUND(principal × ((target_pct / cycle_days) × multiplier / 100), 2)
 * Projections always use the 1.0x baseline multiplier: they describe the
 * target, never a promise. Profits are swept out at cycle end (not
 * compounded), so the annualized figure is simple, not compounded.
 */

export type EstimatorPackage = {
  id: string;
  name: string;
  minDeposit: number;
  maxDeposit: number | null;
  cycleDays: number;
  targetReturnPct: number;
  soldOut: boolean;
};

export type Projection = {
  daily: number;
  cycle: number;
  annualizedPct: number;
  /** Cumulative projected profit at the end of each active day (index 0 = day 0). */
  cumulative: number[];
};

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function projectReturns(
  principal: number,
  pkg: Pick<EstimatorPackage, "cycleDays" | "targetReturnPct">,
  multiplier = 1,
): Projection {
  const safePrincipal = Number.isFinite(principal) && principal > 0 ? principal : 0;
  const daily = round2(
    safePrincipal * (((pkg.targetReturnPct / pkg.cycleDays) * multiplier) / 100),
  );
  const cumulative = Array.from({ length: pkg.cycleDays + 1 }, (_, day) => round2(daily * day));
  return {
    daily,
    cycle: cumulative[pkg.cycleDays] ?? 0,
    annualizedPct: round2((pkg.targetReturnPct * 365) / pkg.cycleDays),
    cumulative,
  };
}

/** The tier an amount falls into, preferring open tiers. */
export function tierForAmount(
  amount: number,
  packages: EstimatorPackage[],
): EstimatorPackage | undefined {
  const fits = (p: EstimatorPackage) =>
    amount >= p.minDeposit && (p.maxDeposit === null || amount <= p.maxDeposit);
  return packages.find((p) => fits(p) && !p.soldOut) ?? packages.find(fits);
}

/** Clamp an amount into a package's deposit range. */
export function clampToTier(amount: number, pkg: EstimatorPackage): number {
  const upper = pkg.maxDeposit ?? Number.POSITIVE_INFINITY;
  return Math.min(Math.max(amount, pkg.minDeposit), upper);
}

// ---------------------------------------------------------------------------
// Slider scale: $100 → $50,000+ spread logarithmically so small and large
// amounts both get usable travel. Values snap to friendly steps.
// ---------------------------------------------------------------------------
export const SLIDER_MIN = 100;
export const SLIDER_MAX = 50_000;

export function sliderToAmount(t: number): number {
  const clamped = Math.min(Math.max(t, 0), 1);
  const raw = SLIDER_MIN * Math.pow(SLIDER_MAX / SLIDER_MIN, clamped);
  const step = raw < 1_000 ? 50 : raw < 10_000 ? 250 : 1_000;
  return Math.min(SLIDER_MAX, Math.max(SLIDER_MIN, Math.round(raw / step) * step));
}

export function amountToSlider(amount: number): number {
  const a = Math.min(Math.max(amount, SLIDER_MIN), SLIDER_MAX);
  return Math.log(a / SLIDER_MIN) / Math.log(SLIDER_MAX / SLIDER_MIN);
}
