import type { RunType } from "./types";

export const MIN_RUNS_PER_WEEK = 2;
export const MAX_RUNS_PER_WEEK = 6;

const DEFAULTS: Record<number, RunType[]> = {
  2: ["easy", "long"],
  3: ["easy", "tempo", "long"],
  4: ["easy", "intervals", "easy", "long"],
  5: ["easy", "intervals", "recovery", "tempo", "long"],
  6: ["easy", "intervals", "recovery", "tempo", "easy", "long"],
};

/** Default run types for a week with `count` runs. The last run is always the long run. */
export function defaultWeeklyTypes(count: number): RunType[] {
  const n = Math.min(MAX_RUNS_PER_WEEK, Math.max(MIN_RUNS_PER_WEEK, Math.round(count)));
  return [...DEFAULTS[n]];
}
