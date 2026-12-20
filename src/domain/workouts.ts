import type { PaceRange, TrainingPaces } from "./trainingPaces";
import type { PlannedRun } from "./types";

export type StepKind = "warmup" | "steady" | "work" | "recover" | "cooldown";

export interface WorkoutStep {
  kind: StepKind;
  distanceKm: number;
  pace: PaceRange;
  /** For repeated work: how many times work+recover is run. */
  repeat?: number;
}

export interface Workout {
  steps: WorkoutStep[];
  totalKm: number;
}

const WARMUP_KM = 1.5;
const COOLDOWN_KM = 1;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Interval rep length by how much work the session holds. */
export function repDistanceKm(mainKm: number): number {
  if (mainKm < 3) return 0.4;
  if (mainKm < 5) return 0.8;
  return 1;
}

/**
 * Structured session for a planned run. Easy, long and recovery runs are one steady block;
 * tempo is warm-up, tempo block, cool-down; intervals are warm-up, repeats with jog
 * recoveries of half the rep length, cool-down.
 */
export function buildWorkout(run: PlannedRun, paces: TrainingPaces): Workout {
  const p = paces.byType;
  if (run.type !== "tempo" && run.type !== "intervals") {
    return { steps: [{ kind: "steady", distanceKm: run.distanceKm, pace: p[run.type] }], totalKm: run.distanceKm };
  }

  const warmup = round1(Math.min(WARMUP_KM, run.distanceKm * 0.25));
  const cooldown = round1(Math.min(COOLDOWN_KM, run.distanceKm * 0.2));
  const mainKm = Math.max(1, run.distanceKm - warmup - cooldown);
  const wu: WorkoutStep = { kind: "warmup", distanceKm: warmup, pace: p.easy };
  const cd: WorkoutStep = { kind: "cooldown", distanceKm: cooldown, pace: p.easy };

  if (run.type === "tempo") {
    const steps = [wu, { kind: "work" as const, distanceKm: round1(mainKm), pace: p.tempo }, cd];
    return { steps, totalKm: round1(warmup + round1(mainKm) + cooldown) };
  }

  const rep = repDistanceKm(mainKm);
  const jog = rep / 2;
  const repeat = Math.max(2, Math.round(mainKm / (rep + jog)));
  const steps: WorkoutStep[] = [
    wu,
    { kind: "work", distanceKm: rep, pace: p.intervals, repeat },
    { kind: "recover", distanceKm: jog, pace: p.recovery, repeat },
    cd,
  ];
  return { steps, totalKm: round1(warmup + repeat * (rep + jog) + cooldown) };
}
