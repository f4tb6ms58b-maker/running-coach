import { describe, expect, it } from "vitest";
import { compliance, completionsByPlannedId } from "./compliance";
import { dailyTotals, formZone, performanceSeries } from "./performance";
import { moveRun, weekStart } from "./schedule";
import { intensityFactor, plannedStress, runStress, thresholdPaceSec } from "./stress";
import { recommendedPaces } from "./trainingPaces";
import type { Athlete, CompletedRun, PlannedRun, TrainingPlan } from "./types";
import { summarizeWeek } from "./weekSummary";
import { buildWorkout, repDistanceKm } from "./workouts";

const athlete: Athlete = { id: "a", name: "x", experience: "intermediate", currentWeeklyKm: 20, best5kMin: 25 };
const paces = recommendedPaces(athlete);
const pr = (id: string, date: string, type: PlannedRun["type"], distanceKm: number): PlannedRun => ({ id, date, type, distanceKm });
const done = (date: string, distanceKm: number, plannedRunId?: string): CompletedRun => ({
  id: `c-${date}-${plannedRunId ?? "free"}`, date, distanceKm, durationSec: distanceKm * 360, plannedRunId,
});

describe("stress", () => {
  const thr = 300; // 5:00/km threshold

  it("scores one hour at threshold as 100", () => {
    const s = runStress(12, 3600, thr);
    expect(s.intensityFactor).toBe(1);
    expect(s.tss).toBeCloseTo(100);
  });

  it("scores slower running much lower per hour", () => {
    expect(runStress(9, 3600, thr).tss).toBeCloseTo(56.25); // 6:40/km -> IF 0.75
    expect(intensityFactor(0, thr)).toBe(0);
    expect(runStress(0, 100, thr).tss).toBe(0);
  });

  it("derives threshold pace from VDOT (~5:15/km for a 25:00 5k)", () => {
    const t = thresholdPaceSec(paces.vdot);
    expect(t).toBeGreaterThan(305);
    expect(t).toBeLessThan(325);
  });

  it("estimates more stress for a tempo than an easy run of the same distance", () => {
    const easy = plannedStress({ type: "recovery", distanceKm: 8 }, paces.vdot);
    const tempo = plannedStress({ type: "quality", session: "tempo", distanceKm: 8 }, paces.vdot);
    expect(tempo.tss).toBeGreaterThan(easy.tss);
    expect(easy.durationSec).toBeGreaterThan(tempo.durationSec);
  });
});

describe("performanceSeries", () => {
  it("builds fitness slowly and fatigue quickly", () => {
    const actual = new Map([["2026-01-01", 100]]);
    const s = performanceSeries({ actual, planned: new Map(), from: "2026-01-01", to: "2026-01-03", today: "2026-01-10" });
    expect(s).toHaveLength(3);
    expect(s[0].fitness).toBeCloseTo(100 / 42);
    expect(s[0].fatigue).toBeCloseTo(100 / 7);
    expect(s[0].form).toBe(0); // form uses the previous day
    expect(s[1].form).toBeCloseTo(100 / 42 - 100 / 7);
    expect(s[2].fatigue).toBeLessThan(s[1].fatigue);
  });

  it("projects from planned stress after today", () => {
    const actual = new Map([["2026-01-01", 50], ["2026-01-03", 999]]);
    const planned = new Map([["2026-01-02", 70], ["2026-01-03", 80]]);
    const s = performanceSeries({ actual, planned, from: "2026-01-01", to: "2026-01-03", today: "2026-01-02" });
    expect(s.map((d) => d.projected)).toEqual([false, true, true]);
    expect(s.map((d) => d.tss)).toEqual([50, 70, 80]);
  });

  it("starts from a seed load and holds steady when the load equals it", () => {
    const actual = new Map([["2026-01-01", 40], ["2026-01-02", 40]]);
    const s = performanceSeries({ actual, planned: new Map(), from: "2026-01-01", to: "2026-01-02", today: "2026-01-05", seed: 40 });
    expect(s[1].fitness).toBeCloseTo(40);
    expect(s[1].form).toBeCloseTo(0);
  });

  it("sums several runs on one day", () => {
    expect(dailyTotals([{ date: "d", tss: 20 }, { date: "d", tss: 30 }]).get("d")).toBe(50);
  });

  it("names form zones", () => {
    expect(formZone(20)).toBe("veryFresh");
    expect(formZone(10)).toBe("fresh");
    expect(formZone(0)).toBe("neutral");
    expect(formZone(-20)).toBe("productive");
    expect(formZone(-40)).toBe("overreaching");
  });
});

describe("compliance", () => {
  const plan = pr("r1", "2026-01-05", "recovery", 10);
  it("grades by distance done against planned", () => {
    expect(compliance(plan, done("2026-01-05", 10), "2026-01-06")).toBe("complete");
    expect(compliance(plan, done("2026-01-05", 8), "2026-01-06")).toBe("complete");
    expect(compliance(plan, done("2026-01-05", 6), "2026-01-06")).toBe("partial");
    expect(compliance(plan, done("2026-01-05", 14), "2026-01-06")).toBe("partial");
    expect(compliance(plan, done("2026-01-05", 3), "2026-01-06")).toBe("off");
  });

  it("marks missed only once the day has passed", () => {
    expect(compliance(plan, undefined, "2026-01-06")).toBe("missed");
    expect(compliance(plan, undefined, "2026-01-05")).toBe("planned");
    expect(compliance(undefined, done("2026-01-05", 5), "2026-01-06")).toBe("unplanned");
  });

  it("indexes logged runs by planned id", () => {
    const m = completionsByPlannedId([done("2026-01-05", 5, "r1"), done("2026-01-06", 4)]);
    expect(m.size).toBe(1);
    expect(m.get("r1")?.distanceKm).toBe(5);
  });
});

describe("summarizeWeek", () => {
  it("totals planned, done and missed for a date range", () => {
    const planned = [pr("a", "2026-01-04", "recovery", 5), pr("b", "2026-01-06", "quality", 6), pr("c", "2026-01-09", "long", 10)];
    const logged = [done("2026-01-04", 5.2, "a"), done("2026-01-07", 3)];
    const s = summarizeWeek(planned, logged, "2026-01-04", "2026-01-10", "2026-01-08");
    expect(s).toEqual({ plannedKm: 21, doneKm: 8.2, plannedRuns: 3, doneRuns: 1, missedRuns: 1 });
  });
});

describe("buildWorkout", () => {
  it("keeps recovery runs as one steady block at easy pace", () => {
    const w = buildWorkout(pr("e", "d", "recovery", 8), paces);
    expect(w.steps).toHaveLength(1);
    expect(w.steps[0]).toMatchObject({ kind: "steady", distanceKm: 8, pace: paces.zones.easy });
  });

  it("wraps tempo in a warm-up and cool-down", () => {
    const w = buildWorkout({ ...pr("t", "d", "quality", 8), session: "tempo" }, paces);
    expect(w.steps.map((s) => s.kind)).toEqual(["warmup", "work", "cooldown"]);
    expect(w.steps[1].pace).toEqual(paces.zones.threshold);
    expect(w.totalKm).toBeCloseTo(8);
  });

  it("builds 1000 m repeats with 400 m jog recoveries", () => {
    const w = buildWorkout({ ...pr("i", "d", "quality", 8), session: "vo2-1k" }, paces);
    const work = w.steps.find((s) => s.kind === "work")!;
    const rec = w.steps.find((s) => s.kind === "recover")!;
    expect(work.distanceKm).toBe(1);
    expect(rec.distanceKm).toBe(0.4);
    expect(work.repeat).toBe(rec.repeat);
    expect(work.repeat).toBeGreaterThanOrEqual(2);
    expect(Math.abs(w.totalKm - 8)).toBeLessThan(1);
  });

  it("chooses shorter reps for smaller sessions", () => {
    expect(repDistanceKm(2)).toBe(0.4);
    expect(repDistanceKm(4)).toBe(0.8);
    expect(repDistanceKm(6)).toBe(1);
    const small = buildWorkout({ ...pr("i", "d", "quality", 3), session: "vo2-800" }, paces);
    expect(small.steps.find((s) => s.kind === "work")!.repeat).toBeGreaterThanOrEqual(2);
  });
});

describe("schedule", () => {
  const plan: TrainingPlan = {
    athleteId: "a",
    settings: { goalDistanceKm: 10, weeks: 1, startDate: "2026-01-04", weeklyTypes: ["recovery", "long"] },
    runs: [pr("a", "2026-01-04", "recovery", 5), pr("b", "2026-01-08", "long", 10)],
  };

  it("moves a run and keeps date order", () => {
    const moved = moveRun(plan, "a", "2026-01-09");
    expect(moved.runs.map((r) => r.id)).toEqual(["b", "a"]);
    expect(moved.runs[1].date).toBe("2026-01-09");
    expect(plan.runs[0].date).toBe("2026-01-04"); // original untouched
  });

  it("finds the Sunday that starts the week", () => {
    expect(weekStart("2026-12-20")).toBe("2026-12-20"); // a Sunday
    expect(weekStart("2026-12-23")).toBe("2026-12-20");
    expect(weekStart("2027-01-02")).toBe("2026-12-27");
  });
});
