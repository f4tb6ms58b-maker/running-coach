import { addDays } from "./dates";
import type { CompletedRun } from "./types";

export const LOAD_WINDOW_DAYS = 28;

/** Average km per week logged in the last 4 weeks up to `today` (inclusive). */
export function recentWeeklyKm(runs: CompletedRun[], today: string): number {
  const from = addDays(today, -LOAD_WINDOW_DAYS);
  const km = runs.filter((r) => r.date > from && r.date <= today).reduce((s, r) => s + r.distanceKm, 0);
  return km / (LOAD_WINDOW_DAYS / 7);
}
