import type { Experience } from "./types";

export const GROWTH_RATE: Record<Experience, number> = {
  beginner: 0.08,
  intermediate: 0.1,
  advanced: 0.12,
};

export const RECOVERY_WEEK_FACTOR = 0.7;
export const RECOVERY_WEEK_EVERY = 4;
const MIN_START_KM = 5;

export function weeklyCapKm(goalDistanceKm: number): number {
  return Math.max(15, goalDistanceKm * 3.5);
}

export function isRecoveryWeek(weekIndex: number): boolean {
  return (weekIndex + 1) % RECOVERY_WEEK_EVERY === 0;
}

/** Plans this long or longer end with a two-week taper. */
export const TAPER_MIN_WEEKS = 6;
/** Share of the built volume in the last two weeks: [second-to-last, last]. */
export const TAPER_FACTORS = [0.8, 0.6] as const;

/**
 * Weekly km for each week. Volume grows by the experience rate up to the cap;
 * every 4th week is a recovery week at 70% that does not advance the build.
 * Plans of 6+ weeks end with a taper (80%, then 60%) so the runner arrives fresh.
 */
export function weeklyVolumes(
  currentWeeklyKm: number,
  experience: Experience,
  goalDistanceKm: number,
  weeks: number,
): number[] {
  const cap = weeklyCapKm(goalDistanceKm);
  const rate = GROWTH_RATE[experience];
  let base = Math.min(cap, Math.max(MIN_START_KM, currentWeeklyKm));
  const volumes: number[] = [];
  for (let w = 0; w < weeks; w++) {
    const fromEnd = weeks - 1 - w;
    if (weeks >= TAPER_MIN_WEEKS && fromEnd < 2) {
      volumes.push(base * TAPER_FACTORS[1 - fromEnd]);
    } else if (isRecoveryWeek(w)) {
      volumes.push(base * RECOVERY_WEEK_FACTOR);
    } else {
      volumes.push(base);
      base = Math.min(cap, base * (1 + rate));
    }
  }
  return volumes;
}
