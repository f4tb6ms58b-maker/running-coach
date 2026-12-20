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

/** The weekly range may span at most this much (km). */
export const MAX_RANGE_SPREAD_KM = 5;
/** A lighter week inside a range plan: 80% of the week before. */
export const RANGE_RECOVERY_FACTOR = 0.8;

export type WeekKind = "build" | "recovery" | "taper";

export interface WeekVolume {
  km: number;
  kind: WeekKind;
  /** 0 at the first build week, 1 at the last: how far along the build this week is. */
  progress: number;
}

/**
 * Weekly km for a plan with a weekly range: build weeks climb evenly from the bottom of the
 * range to the top; every 4th week is lighter (80%); plans of 6+ weeks end with a taper.
 * The lighter weeks and the taper fall below the range on purpose.
 */
export function rangeVolumes(minKm: number, maxKm: number, weeks: number): WeekVolume[] {
  const lo = Math.max(MIN_START_KM, Math.min(minKm, maxKm));
  const hi = Math.max(lo, maxKm);
  const kinds: WeekKind[] = Array.from({ length: weeks }, (_, w) =>
    weeks >= TAPER_MIN_WEEKS && weeks - 1 - w < 2 ? "taper" : isRecoveryWeek(w) ? "recovery" : "build",
  );
  const builds = kinds.filter((k) => k === "build").length;
  let k = 0;
  let last = { km: lo, progress: 0 };
  return kinds.map((kind, w) => {
    if (kind === "build") {
      const progress = builds > 1 ? k / (builds - 1) : 0;
      k++;
      last = { km: lo + (hi - lo) * progress, progress };
      return { km: last.km, kind, progress };
    }
    if (kind === "recovery") return { km: last.km * RANGE_RECOVERY_FACTOR, kind, progress: last.progress };
    return { km: hi * TAPER_FACTORS[1 - (weeks - 1 - w)], kind, progress: 1 };
  });
}

/** The older single-number plans, in the same shape (progress counted over build weeks). */
export function legacyVolumes(currentWeeklyKm: number, experience: Experience, goalDistanceKm: number, weeks: number): WeekVolume[] {
  const km = weeklyVolumes(currentWeeklyKm, experience, goalDistanceKm, weeks);
  const kinds: WeekKind[] = km.map((_, w) => (weeks >= TAPER_MIN_WEEKS && weeks - 1 - w < 2 ? "taper" : isRecoveryWeek(w) ? "recovery" : "build"));
  const builds = kinds.filter((k) => k === "build").length;
  let k = 0;
  let progress = 0;
  return km.map((v, w) => {
    if (kinds[w] === "build") progress = builds > 1 ? k++ / (builds - 1) : 0;
    return { km: v, kind: kinds[w], progress: kinds[w] === "taper" ? 1 : progress };
  });
}

/** The longest a long run gets, by goal distance. */
export function longRunCapKm(goalDistanceKm: number): number {
  if (goalDistanceKm > 42.2) return 35;
  if (goalDistanceKm >= 42) return 32;
  if (goalDistanceKm >= 21) return 22;
  if (goalDistanceKm >= 10) return 16;
  return 12;
}
