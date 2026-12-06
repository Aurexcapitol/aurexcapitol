import { describe, expect, it } from "vitest";
import {
  amountToSlider,
  clampToTier,
  projectReturns,
  sliderToAmount,
  tierForAmount,
  type EstimatorPackage,
} from "./estimator";

const pkg = (over: Partial<EstimatorPackage>): EstimatorPackage => ({
  id: "p",
  name: "Tier",
  minDeposit: 100,
  maxDeposit: 999.99,
  cycleDays: 30,
  targetReturnPct: 15,
  soldOut: false,
  ...over,
});

describe("projectReturns", () => {
  it("matches the hero example: $5,000 at 15% / 30 days = $25/day, $450 by day 18", () => {
    const p = projectReturns(5000, { cycleDays: 30, targetReturnPct: 15 });
    expect(p.daily).toBe(25);
    expect(p.cumulative[18]).toBe(450);
    expect(p.cycle).toBe(750);
  });

  it("rounds the daily credit to cents like the engine", () => {
    // 1234 × (8/30)/100 = 3.29066… → 3.29
    const p = projectReturns(1234, { cycleDays: 30, targetReturnPct: 8 });
    expect(p.daily).toBe(3.29);
    expect(p.cycle).toBe(98.7);
  });

  it("annualizes simply (profits are paid out, not compounded)", () => {
    expect(projectReturns(1000, { cycleDays: 30, targetReturnPct: 12 }).annualizedPct).toBe(146);
    expect(projectReturns(1000, { cycleDays: 7, targetReturnPct: 2 }).annualizedPct).toBe(104.29);
  });

  it("treats invalid principal as zero", () => {
    expect(projectReturns(Number.NaN, { cycleDays: 30, targetReturnPct: 10 }).cycle).toBe(0);
    expect(projectReturns(-50, { cycleDays: 30, targetReturnPct: 10 }).daily).toBe(0);
  });
});

describe("tierForAmount", () => {
  const tiers = [
    pkg({ id: "a", minDeposit: 100, maxDeposit: 999.99 }),
    pkg({ id: "b", minDeposit: 1000, maxDeposit: 9999.99 }),
    pkg({ id: "c", minDeposit: 10000, maxDeposit: null }),
  ];
  it("picks the tier whose range contains the amount", () => {
    expect(tierForAmount(500, tiers)?.id).toBe("a");
    expect(tierForAmount(1000, tiers)?.id).toBe("b");
    expect(tierForAmount(75000, tiers)?.id).toBe("c");
  });
  it("prefers an open tier over a sold-out one", () => {
    const withSoldOut = [pkg({ id: "x", soldOut: true }), ...tiers];
    expect(tierForAmount(500, withSoldOut)?.id).toBe("a");
  });
});

describe("clampToTier", () => {
  it("keeps the amount inside the tier range", () => {
    expect(clampToTier(50, pkg({}))).toBe(100);
    expect(clampToTier(5000, pkg({}))).toBe(999.99);
    expect(clampToTier(5000, pkg({ maxDeposit: null }))).toBe(5000);
  });
});

describe("slider scale", () => {
  it("covers $100 to $50,000 and round-trips", () => {
    expect(sliderToAmount(0)).toBe(100);
    expect(sliderToAmount(1)).toBe(50000);
    for (const amount of [100, 1000, 5000, 25000]) {
      expect(Math.abs(sliderToAmount(amountToSlider(amount)) - amount)).toBeLessThanOrEqual(1000);
    }
  });
});
