import { daysBetween } from "./dates";
import type { PlannedRun } from "./types";

export interface PlanWeek {
  weekNumber: number;
  runs: PlannedRun[];
  totalKm: number;
}

/** Group planned runs into plan weeks counted from the start date. */
export function groupByWeek(runs: PlannedRun[], startDate: string): PlanWeek[] {
  const weeks = new Map<number, PlannedRun[]>();
  for (const run of runs) {
    const n = Math.floor(daysBetween(startDate, run.date) / 7) + 1;
    weeks.set(n, [...(weeks.get(n) ?? []), run]);
  }
  return [...weeks.entries()]
    .sort(([a], [b]) => a - b)
    .map(([weekNumber, weekRuns]) => ({
      weekNumber,
      runs: weekRuns,
      totalKm: Math.round(weekRuns.reduce((s, r) => s + r.distanceKm, 0) * 10) / 10,
    }));
}
