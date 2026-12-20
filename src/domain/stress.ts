import type { LongStyle, PlannedRun, QualitySession, RunType } from "./types";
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
export const SESSION_INTENSITY: Record<Exclude<RunType, "quality"> | QualitySession, number> = {
  recovery: 0.65,
  long: 0.65,
  strides: 0.68,
  fartlek: 0.76,
  hills: 0.75,
  progression: 0.74,
  tempo: 0.8,
  cruise: 0.8,
  "vo2-1k": 0.82,
  "vo2-800": 0.82,
  ladder: 0.82,
  speed: 0.8,
  "race-pace": 0.79,
};

/** Long runs with faster parts are a little harder than an easy long run. */
export const LONG_STYLE_INTENSITY: Record<LongStyle, number> = { easy: 0.65, "fast-finish": 0.68, steady: 0.7, "race-blocks": 0.72 };

export function sessionIntensity(run: Pick<PlannedRun, "type" | "session" | "longStyle" | "race">): number {
  if (run.race) return 0.85;
  if (run.type === "quality") return SESSION_INTENSITY[run.session ?? "tempo"];
  if (run.type === "long") return LONG_STYLE_INTENSITY[run.longStyle ?? "easy"];
  return SESSION_INTENSITY[run.type];
}

/** Expected duration (sec) and stress of a planned run. */
export function plannedStress(run: Pick<PlannedRun, "type" | "distanceKm" | "session" | "longStyle" | "race">, vdot: number): Stress & { durationSec: number } {
  const pace = paceAtIntensity(vdot, sessionIntensity(run));
  const durationSec = pace * run.distanceKm;
  return { ...runStress(run.distanceKm, durationSec, thresholdPaceSec(vdot)), durationSec };
}
