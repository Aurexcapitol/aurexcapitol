// Cycle timing shown on the investor overview. The daily engine credits
// active investments at 00:00 UTC, one active day per run; paused days do not
// count, so every date here is an estimate that assumes no pauses.

const DAY_MS = 86_400_000;

/** The next 00:00 UTC strictly after `now`. */
export function nextAccrualAt(now: Date): Date {
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return new Date(midnight + DAY_MS);
}

/**
 * When the current cycle should complete if trading never pauses: the run
 * that credits the last remaining active day. Returns null when the cycle is
 * frozen (market pause or capital exit pending).
 */
export function estimatedUnlockAt(input: {
  now: Date;
  cycleDays: number;
  activeDaysCompleted: number;
  frozen: boolean;
}): Date | null {
  if (input.frozen) return null;
  const remaining = Math.max(input.cycleDays - input.activeDaysCompleted, 1);
  return new Date(nextAccrualAt(input.now).getTime() + (remaining - 1) * DAY_MS);
}

/** Whole hours (rounded up) until `then`, minimum 0. */
export function hoursUntil(now: Date, then: Date): number {
  return Math.max(0, Math.ceil((then.getTime() - now.getTime()) / 3_600_000));
}

/** Per-active-day target at the given multiplier, rounded to cents like the engine. */
export function dailyTarget(
  principal: number,
  targetPct: number,
  cycleDays: number,
  multiplier = 1,
) {
  return Math.round(principal * (targetPct / cycleDays) * multiplier) / 100;
}
