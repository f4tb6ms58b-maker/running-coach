import type { Athlete, Experience } from "./types";

export const GROWTH_RATE: Record<Experience, number> = {
  beginner: 0.08,
  intermediate: 0.1,
  advanced: 0.12,
};

export const RECOVERY_WEEK_FACTOR = 0.7;
/** A lighter week every 4th week; every 3rd for beginners and runners of 50 and over (coaching convention, no trials). */
export const RECOVERY_WEEK_EVERY = 4;
export const RECOVERY_WEEK_EVERY_CAUTIOUS = 3;
export const CAUTIOUS_AGE = 50;
const MIN_START_KM = 5;

export function weeklyCapKm(goalDistanceKm: number): number {
  return Math.max(15, goalDistanceKm * 3.5);
}

/** How often a lighter week comes for this runner. */
export function recoveryEvery(athlete: Pick<Athlete, "experience" | "age">): number {
  return athlete.experience === "beginner" || (athlete.age ?? 0) >= CAUTIOUS_AGE ? RECOVERY_WEEK_EVERY_CAUTIOUS : RECOVERY_WEEK_EVERY;
}

export function isRecoveryWeek(weekIndex: number, every = RECOVERY_WEEK_EVERY): boolean {
  return (weekIndex + 1) % every === 0;
}

/**
 * The taper: each entry is a share of the peak weekly volume, one per final week. Volume drops
 * 40–60% overall while the hard sessions stay (Bosquet 2007: two weeks, 41–60% less volume,
 * intensity and frequency kept); each week lighter than the one before (Smyth 2021: stricter
 * tapers ran faster marathons). About a week for 5 and 10 km, two for a half, three for a
 * marathon on a long plan. Plans under 4 weeks do not taper.
 */
export function taperFactors(weeks: number, goalDistanceKm: number): number[] {
  if (weeks < 4) return [];
  if (goalDistanceKm >= 42 && weeks >= 16) return [0.8, 0.65, 0.5];
  if (goalDistanceKm >= 21 && weeks >= 6) return [0.75, 0.55];
  return [0.6];
}

/** Week kinds: the taper at the end, a lighter week every `every` weeks, the rest builds. */
export function weekKinds(weeks: number, goalDistanceKm: number, every = RECOVERY_WEEK_EVERY): WeekKind[] {
  const taper = taperFactors(weeks, goalDistanceKm).length;
  return Array.from({ length: weeks }, (_, w) => (weeks - 1 - w < taper ? "taper" : isRecoveryWeek(w, every) ? "recovery" : "build"));
}

/**
 * Weekly km for each week. Volume grows by the experience rate up to the cap (8–12% a week,
 * well inside the 30%-in-two-weeks that raised injuries in novices, Nielsen 2014); every
 * `every`th week is a recovery week at 70% that does not advance the build; the plan ends
 * with the taper (see taperFactors).
 */
export function weeklyVolumes(
  currentWeeklyKm: number,
  experience: Experience,
  goalDistanceKm: number,
  weeks: number,
  every = RECOVERY_WEEK_EVERY,
): number[] {
  const cap = weeklyCapKm(goalDistanceKm);
  const rate = GROWTH_RATE[experience];
  const taper = taperFactors(weeks, goalDistanceKm);
  let base = Math.min(cap, Math.max(MIN_START_KM, currentWeeklyKm));
  const volumes: number[] = [];
  for (let w = 0; w < weeks; w++) {
    const fromEnd = weeks - 1 - w;
    if (fromEnd < taper.length) {
      volumes.push(base * taper[taper.length - 1 - fromEnd]);
    } else if (isRecoveryWeek(w, every)) {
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
 * range to the top; every `every`th week is lighter (80%); the plan ends with the taper.
 * The lighter weeks and the taper fall below the range on purpose.
 */
export function rangeVolumes(minKm: number, maxKm: number, weeks: number, goalDistanceKm = 10, every = RECOVERY_WEEK_EVERY): WeekVolume[] {
  const lo = Math.max(MIN_START_KM, Math.min(minKm, maxKm));
  const hi = Math.max(lo, maxKm);
  const taper = taperFactors(weeks, goalDistanceKm);
  const kinds = weekKinds(weeks, goalDistanceKm, every);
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
    return { km: hi * taper[taper.length - 1 - (weeks - 1 - w)], kind, progress: 1 };
  });
}

/** The older single-number plans, in the same shape (progress counted over build weeks). */
export function legacyVolumes(currentWeeklyKm: number, experience: Experience, goalDistanceKm: number, weeks: number, every = RECOVERY_WEEK_EVERY): WeekVolume[] {
  const km = weeklyVolumes(currentWeeklyKm, experience, goalDistanceKm, weeks, every);
  const kinds = weekKinds(weeks, goalDistanceKm, every);
  const builds = kinds.filter((k) => k === "build").length;
  let k = 0;
  let progress = 0;
  return km.map((v, w) => {
    if (kinds[w] === "build") progress = builds > 1 ? k++ / (builds - 1) : 0;
    return { km: v, kind: kinds[w], progress: kinds[w] === "taper" ? 1 : progress };
  });
}

/**
 * The long run's largest share of the week, by runs per week. With few runs it has to carry
 * more; from 5 runs on it stays at the usual 25–30% (Daniels; practitioner consensus).
 */
export function longRunShare(runsPerWeek: number): number {
  if (runsPerWeek <= 2) return 0.55;
  if (runsPerWeek === 3) return 0.45;
  if (runsPerWeek === 4) return 0.4;
  return 0.3;
}

/** The long run's time cap: 150 min (Daniels), 180 for the marathon (beyond ~3 h adds wear, not fitness). */
export function longRunMaxMin(goalDistanceKm: number): number {
  return goalDistanceKm >= 42 ? 180 : 150;
}

/**
 * No run more than 10% longer than the longest run of the 30 days before it: runs 10–30%
 * longer came with 64% more overuse injuries in 5,205 runners (Frandsen 2025, BJSM).
 */
export const SINGLE_RUN_SPIKE = 1.1;

/** The longest a long run gets, by goal distance. */
export function longRunCapKm(goalDistanceKm: number): number {
  if (goalDistanceKm > 42.2) return 35;
  if (goalDistanceKm >= 42) return 32;
  if (goalDistanceKm >= 21) return 22;
  if (goalDistanceKm >= 10) return 16;
  return 12;
}
