import { type FitnessEstimate, baselineFitness } from "./fitnessEstimate";
import { bmi } from "./fiveKEstimate";
import { predictRaceTimeSec } from "./raceProjection";
import type { Athlete, RunType } from "./types";
import { paceAtIntensity } from "./vdot";

export interface PaceRange {
  /** Faster end, sec/km (smaller number). */
  fastSecPerKm: number;
  /** Slower end, sec/km (bigger number). */
  slowSecPerKm: number;
}

export type CautionReason = "beginner" | "age" | "bmi";

export interface TrainingPaces {
  /**
   * "fiveK": the athlete's real 5 km time; "estimate": guessed from experience/age/BMI;
   * "runs": raised by recent logged runs.
   */
  source: "fiveK" | "estimate" | "runs";
  /** 5 km time that matches the fitness the paces are built on. */
  fiveKSec: number;
  vdot: number;
  byType: Record<RunType, PaceRange>;
  /** Why the easy-type ranges were widened toward slower paces. */
  cautionReasons: CautionReason[];
}

/**
 * Share of VDOT for each run type: [slow end, fast end]. Based on Daniels' training zones;
 * the easy zones are the middle of his 59–74% band, so the range stays useful on a watch.
 */
export const INTENSITY: Record<RunType, [number, number]> = {
  recovery: [0.52, 0.58],
  easy: [0.62, 0.7],
  long: [0.62, 0.68],
  tempo: [0.83, 0.88],
  intervals: [0.95, 1.0],
};

const EASY_TYPES: RunType[] = ["recovery", "easy", "long"];
/** Extra seconds/km allowed at the slow end of easy runs for cautious profiles. */
export const CAUTION_EXTRA_SEC = 15;
const CAUTION_AGE = 50;
const CAUTION_BMI = 30;
const ROUND_TO_SEC = 5;

export function cautionReasons(athlete: Athlete): CautionReason[] {
  const reasons: CautionReason[] = [];
  if (athlete.experience === "beginner") reasons.push("beginner");
  if (athlete.age !== undefined && athlete.age >= CAUTION_AGE) reasons.push("age");
  const b = bmi(athlete);
  if (b !== undefined && b >= CAUTION_BMI) reasons.push("bmi");
  return reasons;
}

/**
 * Recommended pace range for every run type. Fitness (VDOT) sets the paces;
 * age and weight only estimate a missing 5 km time and widen the easy ranges.
 */
export function recommendedPaces(athlete: Athlete, fitness: FitnessEstimate = baselineFitness(athlete)): TrainingPaces {
  const { vdot } = fitness;
  const reasons = cautionReasons(athlete);

  const byType = {} as Record<RunType, PaceRange>;
  for (const type of Object.keys(INTENSITY) as RunType[]) {
    const [slowFraction, fastFraction] = INTENSITY[type];
    const extra = reasons.length > 0 && EASY_TYPES.includes(type) ? CAUTION_EXTRA_SEC : 0;
    byType[type] = {
      fastSecPerKm: roundDown(paceAtIntensity(vdot, fastFraction)),
      slowSecPerKm: roundUp(paceAtIntensity(vdot, slowFraction) + extra),
    };
  }

  return {
    source: fitness.evidence ? "runs" : fitness.baselineSource,
    fiveKSec: predictRaceTimeSec(vdot, 5),
    vdot,
    byType,
    cautionReasons: reasons,
  };
}

export type PaceVerdict = "fast" | "inRange" | "slow";

/** Was an actual pace inside the range? `toleranceSec` forgives small misses. */
export function classifyPace(actualSecPerKm: number, range: PaceRange, toleranceSec = 5): PaceVerdict {
  if (actualSecPerKm < range.fastSecPerKm - toleranceSec) return "fast";
  if (actualSecPerKm > range.slowSecPerKm + toleranceSec) return "slow";
  return "inRange";
}

function roundDown(sec: number): number {
  return Math.floor(sec / ROUND_TO_SEC) * ROUND_TO_SEC;
}

function roundUp(sec: number): number {
  return Math.ceil(sec / ROUND_TO_SEC) * ROUND_TO_SEC;
}
