import { addDays } from "./dates";
import { actualFiveKSec, estimateFiveKSec } from "./fiveKEstimate";
import type { Athlete, CompletedRun, PlannedRun } from "./types";
import { vdotFromRace, vo2AtVelocity } from "./vdot";

/** Only runs from the last 6 weeks say something about current fitness. */
export const FITNESS_WINDOW_DAYS = 42;
/** A tempo run is at most ~88% of VDOT, so VDOT >= vo2 / 0.88 (the cautious reading). */
export const TEMPO_FRACTION = 0.88;
/** A tempo reading may lift fitness at most 5% above what a run has actually proven. */
export const TEMPO_MAX_GAIN = 0.05;

const MIN_DURATION_SEC = 6 * 60;
const MIN_DISTANCE_KM = 1;
const FASTEST_PLAUSIBLE_PACE_SEC = 150; // 2:30/km: anything faster is a typo
const MAX_PLAUSIBLE_VDOT = 85;
/** A best stretch shorter than this overstates fitness (anyone can sprint 1 km). */
export const MIN_BEST_KM = 3;

/**
 * "effort": the run treated as if it were a race. You cannot run faster than your fitness
 * allows, so this is a proven floor: exact for a real race, low for an easy run.
 * "tempo": a tempo run that felt fine, read as threshold pace.
 * "best": the fastest continuous stretch inside a run (from a watch file), read like "effort".
 */
export type EvidenceMethod = "effort" | "tempo" | "best";

export interface FitnessEvidence {
  runId: string;
  date: string;
  distanceKm: number;
  durationSec: number;
  vdot: number;
  method: EvidenceMethod;
}

export interface FitnessEstimate {
  vdot: number;
  baselineVdot: number;
  /** Where the baseline came from: a run the athlete entered, an older 5 km time, or an estimate. */
  baselineSource: "run" | "fiveK" | "estimate";
  /** The run that raised fitness above the baseline, if any. */
  evidence?: FitnessEvidence;
}

/** Fitness from the athlete's details only, before any logged run. */
export function baselineFitness(athlete: Athlete): FitnessEstimate {
  const base = athlete.baseRun;
  if (base && isPlausible({ distanceKm: base.distanceKm, durationSec: base.timeSec })) {
    const vdot = Math.min(MAX_PLAUSIBLE_VDOT, vdotFromRace(base.distanceKm, base.timeSec));
    return { vdot, baselineVdot: vdot, baselineSource: "run" };
  }
  const actual = actualFiveKSec(athlete);
  const vdot = vdotFromRace(5, actual ?? estimateFiveKSec(athlete));
  return { vdot, baselineVdot: vdot, baselineSource: actual ? "fiveK" : "estimate" };
}

function isPlausible(run: Pick<CompletedRun, "distanceKm" | "durationSec">): boolean {
  return (
    run.distanceKm >= MIN_DISTANCE_KM &&
    run.durationSec >= MIN_DURATION_SEC &&
    run.durationSec / run.distanceKm >= FASTEST_PLAUSIBLE_PACE_SEC
  );
}

/** What one logged run says about fitness. */
export function runEvidence(run: CompletedRun, planned?: Pick<PlannedRun, "type" | "session">): FitnessEvidence[] {
  if (!isPlausible(run)) return [];
  const base = { runId: run.id, date: run.date, distanceKm: run.distanceKm, durationSec: run.durationSec };
  const list: FitnessEvidence[] = [{ ...base, vdot: vdotFromRace(run.distanceKm, run.durationSec), method: "effort" }];
  // The fastest stretch inside the run (a tempo block, the last km of a race…), 3 km or more.
  if (run.best && run.best.distanceKm >= MIN_BEST_KM && isPlausible(run.best)) {
    list.push({ ...base, distanceKm: run.best.distanceKm, durationSec: run.best.durationSec, vdot: vdotFromRace(run.best.distanceKm, run.best.durationSec), method: "best" });
  }
  // A tempo that felt hard (1-2) was probably above threshold, so it says nothing reliable.
  if (planned?.type === "quality" && planned.session === "tempo" && (run.feel === undefined || run.feel >= 3)) {
    const velocity = (run.distanceKm * 1000) / (run.durationSec / 60);
    list.push({ ...base, vdot: vo2AtVelocity(velocity) / TEMPO_FRACTION, method: "tempo" });
  }
  return list.filter((e) => e.vdot <= MAX_PLAUSIBLE_VDOT);
}

/**
 * Current fitness: the baseline, raised by the strongest evidence from recent runs.
 * It only moves up; training runs cannot prove a drop, so a slower fitness
 * is set by entering a new 5 km time.
 */
export function estimateFitness(
  athlete: Athlete,
  completed: CompletedRun[],
  plannedRuns: PlannedRun[],
  today: string,
): FitnessEstimate {
  const baseline = baselineFitness(athlete);
  const plannedById = new Map(plannedRuns.map((p) => [p.id, p]));
  const from = addDays(today, -FITNESS_WINDOW_DAYS);

  const evidence = completed
    .filter((r) => r.date > from && r.date <= today && !r.unmeasured)
    .flatMap((r) => runEvidence(r, r.plannedRunId ? plannedById.get(r.plannedRunId) : undefined));

  const proven = Math.max(baseline.vdot, ...evidence.filter((e) => e.method !== "tempo").map((e) => e.vdot));
  const tempoCap = proven * (1 + TEMPO_MAX_GAIN);

  let best: FitnessEvidence | undefined;
  for (const e of evidence) {
    const vdot = e.method === "tempo" ? Math.min(e.vdot, tempoCap) : e.vdot;
    if (vdot > (best?.vdot ?? baseline.vdot)) best = { ...e, vdot };
  }

  return best ? { ...baseline, vdot: best.vdot, evidence: best } : baseline;
}
