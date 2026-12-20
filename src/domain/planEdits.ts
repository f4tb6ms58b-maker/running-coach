import type { PlannedRun, TrainingPlan } from "./types";

export type RunChanges = Partial<Pick<PlannedRun, "date" | "type" | "session" | "longStyle" | "distanceKm" | "time" | "note">>;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Planned runs ordered by date, then by time of day (untimed first). */
export function sortRuns(runs: PlannedRun[]): PlannedRun[] {
  return [...runs].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));
}

/** Empty strings clear optional fields; invalid values are rejected. */
function clean(run: PlannedRun): PlannedRun {
  const out: PlannedRun = { id: run.id, date: run.date, type: run.type, distanceKm: run.distanceKm };
  // Only quality runs carry a session; a quality run without one gets the default.
  if (run.type === "quality") out.session = run.session ?? "tempo";
  // Long runs keep their style (none = easy) and the race-day mark.
  if (run.type === "long" && run.longStyle && run.longStyle !== "easy") out.longStyle = run.longStyle;
  if (run.type === "long" && run.race) out.race = true;
  if (!DATE.test(out.date)) throw new Error("תאריך לא תקין");
  if (!(out.distanceKm > 0 && out.distanceKm <= 100)) throw new Error('מרחק צריך להיות בין 0 ל-100 ק"מ');
  out.distanceKm = Math.round(out.distanceKm * 10) / 10;
  const time = run.time?.trim();
  if (time) {
    if (!TIME.test(time)) throw new Error("שעה לא תקינה (למשל 06:30)");
    out.time = time;
  }
  const note = run.note?.trim();
  if (note) out.note = note.slice(0, 500);
  return out;
}

/** Change one planned workout: type, distance, date, time of day, note. */
export function updateRun(plan: TrainingPlan, runId: string, changes: RunChanges): TrainingPlan {
  if (!plan.runs.some((r) => r.id === runId)) throw new Error("האימון לא נמצא");
  const runs = plan.runs.map((r) => (r.id === runId ? clean({ ...r, ...changes }) : r));
  return { ...plan, runs: sortRuns(runs) };
}

/** Add a workout of your own to the plan. */
export function addRun(plan: TrainingPlan, run: Omit<PlannedRun, "id">, id: string): TrainingPlan {
  if (plan.runs.some((r) => r.id === id)) throw new Error("מזהה כפול");
  return { ...plan, runs: sortRuns([...plan.runs, clean({ ...run, id })]) };
}

/** Take a workout out of the plan. */
export function removeRun(plan: TrainingPlan, runId: string): TrainingPlan {
  return { ...plan, runs: plan.runs.filter((r) => r.id !== runId) };
}
