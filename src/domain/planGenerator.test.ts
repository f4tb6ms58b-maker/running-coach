import { describe, expect, it } from "vitest";
import { dayOffsets, generatePlan, splitVolume } from "./planGenerator";
import type { Athlete, PlanSettings } from "./types";
import { isRecoveryWeek, recoveryEvery, taperFactors, weeklyCapKm, weeklyVolumes } from "./weeklyVolume";
import { defaultWeeklyTypes } from "./weeklyTypes";
import { groupByWeek } from "./planWeeks";
import { addDays, daysBetween } from "./dates";

const athlete: Athlete = {
  id: "a1",
  name: "דני",
  experience: "intermediate",
  currentWeeklyKm: 20,
};

const settings: PlanSettings = {
  goalDistanceKm: 10,
  weeks: 8,
  startDate: "2026-01-04",
  weeklyTypes: ["recovery", "quality", "long"],
};

describe("weeklyVolumes", () => {
  it("grows by the experience rate", () => {
    const b = weeklyVolumes(20, "beginner", 21.1, 3);
    const i = weeklyVolumes(20, "intermediate", 21.1, 3);
    const a = weeklyVolumes(20, "advanced", 21.1, 3);
    expect(b[1]).toBeCloseTo(21.6);
    expect(i[1]).toBeCloseTo(22);
    expect(a[1]).toBeCloseTo(22.4);
    expect(i[2]).toBeCloseTo(24.2);
  });

  it("caps at max(15, goal*3.5)", () => {
    expect(weeklyCapKm(5)).toBe(17.5);
    expect(weeklyCapKm(3)).toBe(15);
    expect(weeklyCapKm(42.2)).toBeCloseTo(147.7);
    const v = weeklyVolumes(17, "advanced", 5, 12);
    expect(Math.max(...v)).toBeLessThanOrEqual(17.5);
  });

  it("starts from the cap if current volume is above it", () => {
    expect(weeklyVolumes(40, "beginner", 5, 1)[0]).toBe(17.5);
  });

  it("makes every 4th week a 70% recovery week that does not advance the build", () => {
    const v = weeklyVolumes(20, "intermediate", 42.2, 12);
    expect(isRecoveryWeek(3)).toBe(true);
    expect(isRecoveryWeek(2)).toBe(false);
    expect(v[3]).toBeCloseTo(v[2] * 1.1 * 0.7);
    // week 5 resumes where week 4 would have been
    expect(v[4]).toBeCloseTo(v[2] * 1.1);
    expect(v[7]).toBeCloseTo(v[6] * 1.1 * 0.7);
  });

  it("ends a 10-week marathon plan with a two-week taper, each week lighter", () => {
    const v = weeklyVolumes(20, "intermediate", 42.2, 10);
    // week 8 (index 7) is a recovery week, so the build stops after week 7
    const built = v[6] * 1.1;
    expect(v[7]).toBeCloseTo(built * 0.7);
    expect(v[8]).toBeCloseTo(built * 0.75);
    expect(v[9]).toBeCloseTo(built * 0.55);
    expect(Math.max(...v)).toBeCloseTo(v[6]);
  });

  it("matches the taper to the goal and the plan's length", () => {
    expect(taperFactors(3, 42.2)).toEqual([]);
    expect(taperFactors(5, 42.2)).toEqual([0.6]);
    expect(taperFactors(12, 10)).toEqual([0.6]);
    expect(taperFactors(12, 21.1)).toEqual([0.75, 0.55]);
    expect(taperFactors(18, 42.2)).toEqual([0.8, 0.65, 0.5]);
    for (const f of [taperFactors(12, 10), taperFactors(12, 21.1), taperFactors(18, 42.2)]) {
      const mean = f.reduce((a, b) => a + b, 0) / f.length;
      expect(1 - mean).toBeGreaterThanOrEqual(0.3); // volume drops 30–45% on average
      expect(1 - mean).toBeLessThanOrEqual(0.45);
      for (let i = 1; i < f.length; i++) expect(f[i]).toBeLessThan(f[i - 1]);
    }
  });

  it("gives beginners and runners of 50+ a lighter week every third week", () => {
    expect(recoveryEvery({ experience: "intermediate" })).toBe(4);
    expect(recoveryEvery({ experience: "beginner" })).toBe(3);
    expect(recoveryEvery({ experience: "advanced", age: 55 })).toBe(3);
    const v = weeklyVolumes(20, "beginner", 21.1, 9, 3);
    expect(v[2]).toBeLessThan(v[1]);
    expect(v[5]).toBeLessThan(v[4]);
  });

  it("uses a minimum starting volume for brand-new runners", () => {
    expect(weeklyVolumes(0, "beginner", 5, 1)[0]).toBeGreaterThan(0);
  });
});

describe("splitVolume", () => {
  it("splits by weights and sums to the weekly volume", () => {
    const d = splitVolume(30, ["recovery", "quality", "recovery", "long"]);
    // weights 1 + 1.15 + 1 + 1.8 = 4.95
    expect(d).toEqual([6.1, 7, 6.1, 10.9]);
    expect(d.reduce((a, b) => a + b, 0)).toBeCloseTo(30, 0);
  });
});

describe("dayOffsets", () => {
  it("spreads runs over 7 days without repeating a day", () => {
    for (let n = 2; n <= 6; n++) {
      const o = dayOffsets(n);
      expect(o).toHaveLength(n);
      expect(new Set(o).size).toBe(n);
      expect(Math.min(...o)).toBe(0);
      expect(Math.max(...o)).toBeLessThanOrEqual(6);
    }
  });
});

describe("generatePlan", () => {
  const plan = generatePlan(athlete, settings);

  it("creates weeks * runsPerWeek runs", () => {
    expect(plan.runs).toHaveLength(8 * 3);
    expect(plan.athleteId).toBe("a1");
  });

  it("follows the weekly types and puts the long run last", () => {
    expect(plan.runs.slice(0, 3).map((r) => r.type)).toEqual(["recovery", "quality", "long"]);
    const week1 = plan.runs.slice(0, 3);
    expect(Math.max(...week1.map((r) => r.distanceKm))).toBe(week1[2].distanceKm);
  });

  it("keeps every run inside its own week, in date order", () => {
    plan.runs.forEach((r, idx) => {
      const week = Math.floor(idx / 3);
      const day = daysBetween(settings.startDate, r.date);
      expect(day).toBeGreaterThanOrEqual(week * 7);
      expect(day).toBeLessThan(week * 7 + 7);
    });
  });

  it("gives runs unique ids", () => {
    expect(new Set(plan.runs.map((r) => r.id)).size).toBe(plan.runs.length);
  });
});

describe("defaultWeeklyTypes", () => {
  it("returns the requested count with the long run last", () => {
    for (let n = 2; n <= 6; n++) {
      const t = defaultWeeklyTypes(n);
      expect(t).toHaveLength(n);
      expect(t[n - 1]).toBe("long");
    }
  });

  it("clamps out-of-range counts", () => {
    expect(defaultWeeklyTypes(1)).toHaveLength(2);
    expect(defaultWeeklyTypes(9)).toHaveLength(6);
  });
});

describe("groupByWeek", () => {
  it("groups runs and totals km per week", () => {
    const weeks = groupByWeek(generatePlan(athlete, settings).runs, settings.startDate);
    expect(weeks).toHaveLength(8);
    expect(weeks[0].weekNumber).toBe(1);
    expect(weeks[0].runs).toHaveLength(3);
    expect(weeks[0].totalKm).toBeCloseTo(20, 0);
  });
});

describe("dates", () => {
  it("adds days across month boundaries", () => {
    expect(addDays("2026-01-30", 3)).toBe("2026-02-02");
    expect(daysBetween("2026-01-30", "2026-02-02")).toBe(3);
  });
});

describe("rebuilding a plan", () => {
  it("gives each build its own run ids, so old logged runs are not re-attached to new workouts", () => {
    const a: Athlete = { id: "a", name: "x", experience: "beginner", currentWeeklyKm: 15 };
    const s: PlanSettings = { goalDistanceKm: 10, weeks: 4, startDate: "2026-12-20", weeklyTypes: ["recovery", "long"] };
    const first = generatePlan(a, s, "b1-");
    const second = generatePlan(a, s, "b2-");
    expect(first.runs[0].id).toBe("b1-w1-r1");
    const firstIds = new Set(first.runs.map((r) => r.id));
    expect(second.runs.some((r) => firstIds.has(r.id))).toBe(false);
  });
});
