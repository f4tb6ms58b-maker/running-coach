import type { Athlete } from "./types";

/** Valid range for a 5 km time entered by the user, in minutes. */
export const MIN_5K_MIN = 12;
export const MAX_5K_MIN = 90;

/** Rough 5 km time by experience, for a healthy adult under 35. */
const BASE_5K_MIN = { beginner: 35, intermediate: 28, advanced: 23 } as const;
const AGE_SLOWDOWN_FROM = 35;
const AGE_SLOWDOWN_PER_YEAR = 0.008;
const HIGH_BMI = 30;
const HIGH_BMI_FACTOR = 1.08;

export function bmi(athlete: Pick<Athlete, "weightKg" | "heightCm">): number | undefined {
  const { weightKg, heightCm } = athlete;
  if (!weightKg || !heightCm) return undefined;
  const m = heightCm / 100;
  return weightKg / (m * m);
}

/** The athlete's real 5 km time in seconds, if it is a plausible value. */
export function actualFiveKSec(athlete: Athlete): number | undefined {
  const min = athlete.best5kMin;
  return min !== undefined && min >= MIN_5K_MIN && min <= MAX_5K_MIN ? min * 60 : undefined;
}

/** A conservative guess of the 5 km time (seconds) from experience, age and BMI. */
export function estimateFiveKSec(athlete: Athlete): number {
  let min: number = BASE_5K_MIN[athlete.experience];
  if (athlete.age && athlete.age > AGE_SLOWDOWN_FROM) {
    min *= 1 + AGE_SLOWDOWN_PER_YEAR * (athlete.age - AGE_SLOWDOWN_FROM);
  }
  const b = bmi(athlete);
  if (b !== undefined && b >= HIGH_BMI) min *= HIGH_BMI_FACTOR;
  return Math.min(MAX_5K_MIN, min) * 60;
}
