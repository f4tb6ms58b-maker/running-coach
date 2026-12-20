import type { TrainingPaces } from "./trainingPaces";
import type { StepKind, Workout } from "./workouts";

/** One block of the intensity profile: a stretch of the run, in the order it is run. */
export interface ProfileBlock {
  kind: StepKind;
  /** Share of the whole distance, 0–1 (the blocks add up to 1). */
  share: number;
  /** How hard, 0–1: from the slow end of easy running to the fast end of repetition pace. */
  intensity: number;
}

const speed = (secPerKm: number) => 1000 / secPerKm;

/**
 * The workout as a profile to draw: repeats unrolled (6 × 400 m becomes twelve blocks), each
 * block as wide as its distance and as tall as its pace is hard.
 */
export function workoutProfile(workout: Workout, paces: TrainingPaces): ProfileBlock[] {
  const lo = speed(paces.zones.easy.slowSecPerKm) * 0.95;
  const hi = speed(paces.zones.repetition.fastSecPerKm);
  const steps = workout.steps;
  const runs: { kind: StepKind; km: number; v: number }[] = [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const v = speed((s.pace.fastSecPerKm + s.pace.slowSecPerKm) / 2);
    if (!s.repeat) {
      runs.push({ kind: s.kind, km: s.distanceKm, v });
      continue;
    }
    // Consecutive steps with the same repeat form one block, run `repeat` times in order.
    const block: typeof runs = [];
    let j = i;
    while (j < steps.length && steps[j].repeat === s.repeat) {
      const t = steps[j];
      block.push({ kind: t.kind, km: t.distanceKm, v: speed((t.pace.fastSecPerKm + t.pace.slowSecPerKm) / 2) });
      j++;
    }
    for (let r = 0; r < s.repeat; r++) runs.push(...block);
    i = j - 1;
  }
  const total = runs.reduce((sum, r) => sum + r.km, 0) || 1;
  return runs
    .filter((r) => r.km > 0)
    .map((r) => ({
      kind: r.kind,
      share: r.km / total,
      intensity: Math.min(1, Math.max(0.12, (r.v - lo) / (hi - lo))),
    }));
}
