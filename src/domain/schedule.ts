import type { TrainingPlan } from "./types";

/** Move one planned run to another date, keeping the runs in date order. */
export function moveRun(plan: TrainingPlan, runId: string, date: string): TrainingPlan {
  const runs = plan.runs
    .map((r) => (r.id === runId ? { ...r, date } : r))
    .sort((a, b) => a.date.localeCompare(b.date));
  return { ...plan, runs };
}

/** The Sunday on or before an ISO date (Israeli weeks start on Sunday). */
export function weekStart(isoDate: string): string {
  const day = new Date(`${isoDate}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}
