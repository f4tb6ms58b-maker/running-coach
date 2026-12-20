import type { CompletedRun, PlannedRun } from "./types";

/**
 * complete: 80–120% of the planned distance; partial: 50–80% or 120–150%;
 * off: anything further off; missed: the day passed without a run;
 * planned: still ahead (or today); unplanned: a run that was not in the plan.
 */
export type Compliance = "complete" | "partial" | "off" | "missed" | "planned" | "unplanned";

export function compliance(planned: PlannedRun | undefined, done: CompletedRun | undefined, today: string): Compliance {
  if (!planned) return "unplanned";
  if (!done) return planned.date < today ? "missed" : "planned";
  const ratio = done.distanceKm / planned.distanceKm;
  if (ratio >= 0.8 && ratio <= 1.2) return "complete";
  if (ratio >= 0.5 && ratio <= 1.5) return "partial";
  return "off";
}

/** The logged run for each planned run id (the latest one if logged twice). */
export function completionsByPlannedId(completed: CompletedRun[]): Map<string, CompletedRun> {
  const map = new Map<string, CompletedRun>();
  for (const run of completed) if (run.plannedRunId) map.set(run.plannedRunId, run);
  return map;
}
