import { type FitnessEstimate, baselineFitness } from "./fitnessEstimate";
import { bmi } from "./fiveKEstimate";
import { predictRaceTimeSec } from "./raceProjection";
import type { PaceZone } from "./qualitySessions";
import type { Athlete, PlannedRun } from "./types";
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
  source: "run" | "fiveK" | "estimate" | "runs";
  /** 5 km time that matches the fitness the paces are built on. */
  fiveKSec: number;
  vdot: number;
  /** Pace range for each kind of running: easy runs, long runs, and the hard parts of quality sessions. */
  zones: Record<PaceZone, PaceRange>;
  /** The goal race distance the "race" zone is for. */
  raceKm: number;
  /** Why the easy-type ranges were widened toward slower paces. */
  cautionReasons: CautionReason[];
}

/**
 * Share of VDOT for each pace zone: [slow end, fast end]. Based on Daniels' training zones;
 * the easy zones are the middle of his 59–74% band, so the range stays useful on a watch.
 * "race" is not here: it is the predicted pace for the goal distance.
 */
export const INTENSITY: Record<Exclude<PaceZone, "race">, [number, number]> = {
  recovery: [0.52, 0.58],
  easy: [0.62, 0.7],
  long: [0.62, 0.68],
  marathon: [0.78, 0.82],
  threshold: [0.83, 0.88],
  interval: [0.95, 1.0],
  repetition: [1.02, 1.06],
};

const EASY_ZONES: PaceZone[] = ["recovery", "easy", "long"];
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
export function recommendedPaces(athlete: Athlete, fitness: FitnessEstimate = baselineFitness(athlete), raceKm = 10): TrainingPaces {
  const { vdot } = fitness;
  const reasons = cautionReasons(athlete);

  const zones = {} as Record<PaceZone, PaceRange>;
  for (const zone of Object.keys(INTENSITY) as Exclude<PaceZone, "race">[]) {
    const [slowFraction, fastFraction] = INTENSITY[zone];
    const extra = reasons.length > 0 && EASY_ZONES.includes(zone) ? CAUTION_EXTRA_SEC : 0;
    zones[zone] = {
      fastSecPerKm: roundDown(paceAtIntensity(vdot, fastFraction)),
      slowSecPerKm: roundUp(paceAtIntensity(vdot, slowFraction) + extra),
    };
  }
  const race = predictRaceTimeSec(vdot, raceKm) / raceKm;
  zones.race = { fastSecPerKm: roundDown(race - 3), slowSecPerKm: roundUp(race + 3) };

  return {
    source: fitness.evidence ? "runs" : fitness.baselineSource,
    fiveKSec: predictRaceTimeSec(vdot, 5),
    vdot,
    zones,
    raceKm,
    cautionReasons: reasons,
  };
}

/**
 * The pace a whole run is judged by: easy for recovery runs, long for the long run.
 * Quality sessions mix paces, so their average says little; they have no single target.
 */
export function targetPace(run: Pick<PlannedRun, "type" | "race" | "longStyle">, paces: TrainingPaces): PaceRange | undefined {
  if (run.race) return paces.zones.race;
  if (run.type === "long" && run.longStyle && run.longStyle !== "easy") return undefined;
  if (run.type === "recovery") return paces.zones.easy;
  if (run.type === "long") return paces.zones.long;
  return undefined;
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
