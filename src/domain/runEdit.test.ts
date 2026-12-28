import { describe, expect, it } from "vitest";
import { correctRun } from "./runEdit";
import type { CompletedRun } from "./types";

const run: CompletedRun = {
  id: "a", plannedRunId: "p1", date: "2026-12-20", distanceKm: 10, durationSec: 3300, feel: 3, notes: "רוח",
  source: "fit:1", best: { distanceKm: 5, durationSec: 1500 }, metrics: { avgHr: 150 },
};

describe("correctRun", () => {
  it("changes the values and keeps what the watch recorded", () => {
    const next = correctRun(run, { plannedRunId: "p1", date: "2026-12-21", distanceKm: 10.2, durationSec: 3240, feel: 4, notes: "רוח" });
    expect(next).toEqual({ ...run, date: "2026-12-21", distanceKm: 10.2, durationSec: 3240, feel: 4 });
  });

  it("drops cleared fields instead of keeping them undefined", () => {
    const next = correctRun({ ...run, unmeasured: true }, { plannedRunId: undefined, date: run.date, distanceKm: 10, durationSec: 3300 });
    for (const key of ["plannedRunId", "feel", "notes", "unmeasured"]) expect(key in next).toBe(false);
  });

  it("drops a fast stretch that no longer fits in the run", () => {
    expect(correctRun(run, { date: run.date, distanceKm: 4, durationSec: 1400 }).best).toBeUndefined();
  });
});
