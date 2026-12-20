import { vdotFromRace } from "./vdot";

/**
 * Race time (seconds) that matches a VDOT: the inverse of vdotFromRace,
 * i.e. Daniels' "equivalent performances". Solved by bisection.
 */
export function predictRaceTimeSec(vdot: number, distanceKm: number): number {
  let lo = distanceKm * 90; // 1:30/km, faster than any human
  let hi = distanceKm * 1800; // 30:00/km
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    // A longer time means a lower VDOT.
    if (vdotFromRace(distanceKm, mid) > vdot) lo = mid;
    else hi = mid;
  }
  return Math.round((lo + hi) / 2);
}

export const RACE_DISTANCES_KM = [5, 10, 21.1, 42.2] as const;

/** Weekly km below which a prediction for this distance is likely too optimistic. */
export const MIN_WEEKLY_KM_FOR: Record<number, number> = { 21.1: 25, 42.2: 40 };

export interface RacePrediction {
  distanceKm: number;
  timeSec: number;
  paceSecPerKm: number;
  /** True when weekly volume is too low for the endurance this distance needs. */
  lowVolume: boolean;
}

export function predictRaces(vdot: number, weeklyKm: number): RacePrediction[] {
  return RACE_DISTANCES_KM.map((distanceKm) => {
    const timeSec = predictRaceTimeSec(vdot, distanceKm);
    return {
      distanceKm,
      timeSec,
      paceSecPerKm: timeSec / distanceKm,
      lowVolume: weeklyKm < (MIN_WEEKLY_KM_FOR[distanceKm] ?? 0),
    };
  });
}

export type GoalVerdict = "ambitious" | "realistic" | "conservative";

export interface GoalAssessment {
  goalSec: number;
  goalPaceSecPerKm: number;
  projectedSec: number;
  verdict: GoalVerdict;
}

/** How far is more than 5% from the projection. */
const TOLERANCE = 0.05;

/** Compare a goal time with the predicted time for the same distance. */
export function assessGoal(projectedSec: number, goalKm: number, goalMin: number): GoalAssessment {
  const goalSec = goalMin * 60;
  const ratio = goalSec / projectedSec;
  const verdict: GoalVerdict =
    ratio < 1 - TOLERANCE ? "ambitious" : ratio > 1 + TOLERANCE ? "conservative" : "realistic";
  return { goalSec, goalPaceSecPerKm: goalSec / goalKm, projectedSec, verdict };
}
