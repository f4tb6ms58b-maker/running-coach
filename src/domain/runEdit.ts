import type { CompletedRun } from "./types";

/** What the log form can change; everything else about a run came from the watch or the app. */
export type LoggedValues = Pick<CompletedRun, "plannedRunId" | "date" | "distanceKm" | "durationSec" | "feel" | "notes" | "unmeasured">;

/** A logged run with corrected values. What the watch recorded stays, so it is still recognised as already imported. */
export function correctRun(run: CompletedRun, v: LoggedValues): CompletedRun {
  const next: CompletedRun = { ...run, ...v, plannedRunId: v.plannedRunId, feel: v.feel, notes: v.notes, unmeasured: v.unmeasured };
  // A fast stretch longer than the corrected run cannot be part of it.
  if (next.best && (next.best.distanceKm > next.distanceKm || next.best.durationSec > next.durationSec)) delete next.best;
  // Fields left out or cleared are dropped, not saved as empty.
  for (const key of ["plannedRunId", "feel", "notes", "unmeasured"] as const) if (next[key] === undefined) delete next[key];
  return next;
}
