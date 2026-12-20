import { describe, expect, it } from "vitest";
import { addRun, removeRun, sortRuns, updateRun } from "./planEdits";
import type { TrainingPlan } from "./types";

const plan: TrainingPlan = {
  athleteId: "a",
  settings: { goalDistanceKm: 10, weeks: 1, startDate: "2026-12-20", weeklyTypes: ["recovery", "long"] },
  runs: [
    { id: "r1", date: "2026-12-20", type: "recovery", distanceKm: 5 },
    { id: "r2", date: "2026-12-24", type: "long", distanceKm: 10 },
  ],
};

describe("updateRun", () => {
  it("changes type, distance, date and time, keeping order", () => {
    const p = updateRun(plan, "r1", { type: "quality", session: "tempo", distanceKm: 6.04, date: "2026-12-26", time: "06:30" });
    expect(p.runs.map((r) => r.id)).toEqual(["r2", "r1"]);
    expect(p.runs[1]).toEqual({ id: "r1", date: "2026-12-26", type: "quality", session: "tempo", distanceKm: 6, time: "06:30" });
    expect(plan.runs[0].type).toBe("recovery"); // original untouched
  });
  it("clears time and note with empty strings", () => {
    const withTime = updateRun(plan, "r1", { time: "18:00", note: "בפארק" });
    const cleared = updateRun(withTime, "r1", { time: "", note: "  " });
    expect(cleared.runs[0].time).toBeUndefined();
    expect(cleared.runs[0].note).toBeUndefined();
  });
  it("rejects bad values", () => {
    expect(() => updateRun(plan, "r1", { time: "25:00" })).toThrow();
    expect(() => updateRun(plan, "r1", { distanceKm: 0 })).toThrow();
    expect(() => updateRun(plan, "r1", { date: "tomorrow" })).toThrow();
    expect(() => updateRun(plan, "nope", { distanceKm: 3 })).toThrow();
  });
});

describe("addRun / removeRun", () => {
  it("adds a workout in date order and removes it", () => {
    const p = addRun(plan, { date: "2026-12-22", type: "quality", session: "vo2-1k", distanceKm: 7 }, "x1");
    expect(p.runs.map((r) => r.id)).toEqual(["r1", "x1", "r2"]);
    expect(removeRun(p, "x1").runs.map((r) => r.id)).toEqual(["r1", "r2"]);
  });
  it("orders two workouts on the same day by time", () => {
    const runs = sortRuns([
      { id: "b", date: "2026-12-20", type: "recovery", distanceKm: 3, time: "18:00" },
      { id: "a", date: "2026-12-20", type: "recovery", distanceKm: 3, time: "06:00" },
    ]);
    expect(runs.map((r) => r.id)).toEqual(["a", "b"]);
  });
});
