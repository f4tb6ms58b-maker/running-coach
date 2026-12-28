import type { ImportedRun } from "./activityFiles";
import type { CompletedRun, PlannedRun } from "./types";

export interface ImportPlan {
  /** Runs to log, each matched to the planned workout of that day when there is one. */
  add: Omit<CompletedRun, "id">[];
  /** Already logged (same source, or same day, distance and time). */
  duplicates: number;
}

/** Same run logged by hand: same day, within 300 m and 2 minutes. */
function sameRun(a: Pick<CompletedRun, "date" | "distanceKm" | "durationSec">, b: Pick<CompletedRun, "date" | "distanceKm" | "durationSec">): boolean {
  return a.date === b.date && Math.abs(a.distanceKm - b.distanceKm) <= 0.3 && Math.abs(a.durationSec - b.durationSec) <= 120;
}

/** The workout a run on this day most likely belongs to: planned that day, not logged yet, closest in distance. */
export function matchPlanned(date: string, distanceKm: number, planned: PlannedRun[], isLogged: (id: string) => boolean): PlannedRun | undefined {
  return planned
    .filter((p) => p.date === date && !isLogged(p.id))
    .sort((a, b) => Math.abs(a.distanceKm - distanceKm) - Math.abs(b.distanceKm - distanceKm))[0];
}

/**
 * Which imported runs to log. Skips what is already there; links each new run to an unlogged
 * planned workout on the same day (the one closest in distance).
 */
export function planImport(imported: ImportedRun[], completed: CompletedRun[], planned: PlannedRun[]): ImportPlan {
  const sources = new Set(completed.map((c) => c.source).filter(Boolean));
  const linked = new Set(completed.map((c) => c.plannedRunId).filter(Boolean));
  const add: Omit<CompletedRun, "id">[] = [];
  let duplicates = 0;
  for (const run of [...imported].sort((a, b) => a.date.localeCompare(b.date))) {
    if (sources.has(run.source) || completed.some((c) => sameRun(c, run)) || add.some((c) => sameRun(c, run))) {
      duplicates++;
      continue;
    }
    sources.add(run.source);
    const match = matchPlanned(run.date, run.distanceKm, planned, (id) => linked.has(id));
    if (match) linked.add(match.id);
    add.push({
      date: run.date,
      distanceKm: run.distanceKm,
      durationSec: run.durationSec,
      source: run.source,
      ...(match ? { plannedRunId: match.id } : {}),
      ...(run.best ? { best: run.best } : {}),
      ...(run.metrics && Object.keys(run.metrics).length ? { metrics: run.metrics } : {}),
    });
  }
  return { add, duplicates };
}
