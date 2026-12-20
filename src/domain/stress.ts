import type { PlannedRun, RunType } from "./types";
import { paceAtIntensity } from "./vdot";

/**
 * Running stress score (rTSS-style): one hour at threshold pace = 100.
 * Threshold pace is the pace at 88% of VDOT, the top of the tempo zone.
 */
export const THRESHOLD_FRACTION = 0.88;

export function thresholdPaceSec(vdot: number): number {
  return paceAtIntensity(vdot, THRESHOLD_FRACTION);
}

/** Intensity factor: threshold pace / actual pace (1.0 = at threshold). */
export function intensityFactor(paceSecPerKm: number, thresholdSec: number): number {
  return paceSecPerKm > 0 ? thresholdSec / paceSecPerKm : 0;
}

export interface Stress {
  tss: number;
  intensityFactor: number;
}

export function runStress(distanceKm: number, durationSec: number, thresholdSec: number): Stress {
  if (!(distanceKm > 0) || !(durationSec > 0)) return { tss: 0, intensityFactor: 0 };
  const factor = intensityFactor(durationSec / distanceKm, thresholdSec);
  return { tss: (durationSec / 3600) * factor * factor * 100, intensityFactor: factor };
}

/**
 * Average share of VDOT over a whole session of this type, warm-up and recoveries
 * included, used to estimate the stress of a run that has not happened yet.
 */
export const SESSION_INTENSITY: Record<RunType, number> = {
  recovery: 0.55,
  easy: 0.66,
  long: 0.65,
  tempo: 0.8,
  intervals: 0.82,
};

/** Expected duration (sec) and stress of a planned run. */
export function plannedStress(run: Pick<PlannedRun, "type" | "distanceKm">, vdot: number): Stress & { durationSec: number } {
  const pace = paceAtIntensity(vdot, SESSION_INTENSITY[run.type]);
  const durationSec = pace * run.distanceKm;
  return { ...runStress(run.distanceKm, durationSec, thresholdPaceSec(vdot)), durationSec };
}
