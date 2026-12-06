import { describe, expect, it } from "vitest";
import { dailyTarget, estimatedUnlockAt, hoursUntil, nextAccrualAt } from "./cycle";

describe("nextAccrualAt", () => {
  it("returns the coming 00:00 UTC", () => {
    expect(nextAccrualAt(new Date("2026-12-06T18:30:00Z")).toISOString()).toBe(
      "2026-12-07T00:00:00.000Z",
    );
  });
  it("is strictly after a run that just happened", () => {
    expect(nextAccrualAt(new Date("2026-12-06T00:00:00Z")).toISOString()).toBe(
      "2026-12-07T00:00:00.000Z",
    );
  });
});

describe("estimatedUnlockAt", () => {
  const now = new Date("2026-12-06T18:30:00Z");
  it("counts the remaining active days from the next run", () => {
    const at = estimatedUnlockAt({ now, cycleDays: 30, activeDaysCompleted: 18, frozen: false });
    expect(at?.toISOString()).toBe("2026-12-18T00:00:00.000Z");
  });
  it("is the next run when one day is left", () => {
    const at = estimatedUnlockAt({ now, cycleDays: 7, activeDaysCompleted: 6, frozen: false });
    expect(at?.toISOString()).toBe("2026-12-07T00:00:00.000Z");
  });
  it("has no date while frozen", () => {
    expect(estimatedUnlockAt({ now, cycleDays: 30, activeDaysCompleted: 3, frozen: true })).toBe(
      null,
    );
  });
});

describe("hoursUntil / dailyTarget", () => {
  it("rounds hours up and never goes negative", () => {
    const now = new Date("2026-12-06T18:30:00Z");
    expect(hoursUntil(now, nextAccrualAt(now))).toBe(6);
    expect(hoursUntil(now, new Date("2026-12-01T00:00:00Z"))).toBe(0);
  });
  it("matches the engine formula", () => {
    expect(dailyTarget(5000, 12, 30)).toBe(20);
    expect(dailyTarget(5000, 12, 30, 1.25)).toBe(25);
    expect(dailyTarget(1234.56, 8, 30)).toBe(3.29);
  });
});
