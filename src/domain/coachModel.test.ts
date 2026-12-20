import { describe, expect, it } from "vitest";
import { buildCoachModel } from "./coachModel";
import { generatePlan } from "./planGenerator";
import type { Athlete } from "./types";

const athlete: Athlete = { id: "a", name: "x", experience: "intermediate", currentWeeklyKm: 25, best5kMin: 25 };
const plan = generatePlan(athlete, { goalDistanceKm: 10, weeks: 8, startDate: "2026-12-01", weeklyTypes: ["recovery", "quality", "long"] });

describe("buildCoachModel", () => {
  const completed = [{ id: "c1", plannedRunId: plan.runs[0].id, date: plan.runs[0].date, distanceKm: 5, durationSec: 1950 }];
  const m = buildCoachModel(athlete, plan, completed, "2026-12-20");

  it("covers the plan from the day before it starts to its last run", () => {
    expect(m.series[0].date).toBe("2026-11-30");
    expect(m.series.at(-1)!.date).toBe(m.endDate);
    expect(m.load?.date).toBe("2026-12-20");
  });

  it("starts from the athlete's current load rather than zero", () => {
    expect(m.series[0].fitness).toBeGreaterThan(10);
  });

  it("indexes stress and completions", () => {
    expect(m.runStress.get("c1")!.tss).toBeGreaterThan(0);
    expect(m.plannedStress.size).toBe(plan.runs.length);
    expect(m.doneByPlanned.get(plan.runs[0].id)?.id).toBe("c1");
    expect(m.predictions).toHaveLength(4);
  });

  it("drops fatigue in the taper so form is positive on race week", () => {
    const last = m.series.at(-1)!;
    expect(last.form).toBeGreaterThan(m.series.find((d) => d.date === "2026-12-28")!.form);
  });
});
