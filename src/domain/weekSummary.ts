import { completionsByPlannedId } from "./compliance";
import type { CompletedRun, PlannedRun } from "./types";

export interface WeekSummary {
  plannedKm: number;
  doneKm: number;
  plannedRuns: number;
  doneRuns: number;
  /** Planned runs whose day has passed (or is today) without being logged. */
  missedRuns: number;
}

/**
 * Totals for the runs and logs that fall between `from` and `to` (inclusive ISO dates).
 * Unplanned runs count toward doneKm but not toward doneRuns.
 */
export function summarizeWeek(
  planned: PlannedRun[],
  completed: CompletedRun[],
  from: string,
  to: string,
  today: string,
): WeekSummary {
  const inRange = (d: string) => d >= from && d <= to;
  const weekPlanned = planned.filter((r) => inRange(r.date));
  const done = completionsByPlannedId(completed);
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    plannedKm: round(weekPlanned.reduce((s, r) => s + r.distanceKm, 0)),
    doneKm: round(completed.filter((r) => inRange(r.date)).reduce((s, r) => s + r.distanceKm, 0)),
    plannedRuns: weekPlanned.length,
    doneRuns: weekPlanned.filter((r) => done.has(r.id)).length,
    missedRuns: weekPlanned.filter((r) => !done.has(r.id) && r.date < today).length,
  };
}
