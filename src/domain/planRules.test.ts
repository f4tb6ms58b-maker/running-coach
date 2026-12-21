import { describe, expect, it } from "vitest";
import { groupByWeek } from "./planWeeks";
import { PLAN_RULES_VERSION, fitHardBudget, generatePlan, longRunTimeCapKm, upgradePlan } from "./planGenerator";
import { weekPhases } from "./qualitySessions";
import { recommendedPaces } from "./trainingPaces";
import type { Athlete, Experience, PlanSettings } from "./types";
import { SINGLE_RUN_SPIKE, longRunShare } from "./weeklyVolume";
import { defaultWeeklyTypes } from "./weeklyTypes";
import { buildQuality, buildWorkout, sessionWorkCapKm } from "./workouts";

/** Every goal, 2–6 runs a week, each level, short and long plans, range and older single-number plans. */
const cases: { athlete: Athlete; settings: PlanSettings }[] = [];
for (const goal of [5, 10, 21.1, 42.2])
  for (const runs of [2, 3, 4, 5, 6])
    for (const experience of ["beginner", "intermediate", "advanced"] as Experience[])
      for (const weeks of [6, 12, 18])
        for (const range of [true, false]) {
          const km = { 5: 20, 10: 30, 21.1: 40, 42.2: 55 }[goal]! * (experience === "beginner" ? 0.7 : experience === "advanced" ? 1.4 : 1);
          cases.push({
            athlete: { id: "a", name: "x", experience, currentWeeklyKm: Math.round(km * 0.8), best5kMin: experience === "advanced" ? 20 : 27 },
            settings: {
              goalDistanceKm: goal, weeks, startDate: "2027-01-03", weeklyTypes: defaultWeeklyTypes(runs),
              ...(range ? { weeklyKmMin: Math.round(km * 0.85), weeklyKmMax: Math.round(km * 0.85) + 5 } : {}),
            },
          });
        }

describe(`plan rules across ${cases.length} plans`, () => {
  it("no run is more than 10% longer than the longest of the four weeks before", () => {
    for (const { athlete, settings } of cases) {
      const weeks = groupByWeek(generatePlan(athlete, settings).runs, settings.startDate);
      weeks.forEach((w, i) => {
        if (i === 0) return;
        const before = Math.max(...weeks.slice(Math.max(0, i - 4), i).flatMap((p) => p.runs.map((r) => r.distanceKm)));
        for (const r of w.runs) if (!r.race) expect(r.distanceKm).toBeLessThanOrEqual(before * SINGLE_RUN_SPIKE + 0.11);
      });
    }
  });

  it("the long run keeps its share of the week and its time cap, and is the longest run", () => {
    for (const { athlete, settings } of cases) {
      const cap = longRunTimeCapKm(athlete, settings.goalDistanceKm);
      for (const w of groupByWeek(generatePlan(athlete, settings).runs, settings.startDate)) {
        const long = w.runs.find((r) => r.type === "long" && !r.race);
        if (!long || w.runs.some((r) => r.race)) continue;
        expect(long.distanceKm).toBeLessThanOrEqual(cap + 0.1);
        if (w.runs.length > 1) expect(long.distanceKm).toBeLessThanOrEqual(w.totalKm * longRunShare(w.runs.length) + 0.2);
        for (const r of w.runs) expect(r.distanceKm).toBeLessThanOrEqual(long.distanceKm);
      }
    }
  });

  it("most running is easy: hard km stay under a quarter of the week", () => {
    let worst = 0;
    for (const { athlete, settings } of cases) {
      const paces = recommendedPaces(athlete, undefined, settings.goalDistanceKm);
      for (const w of groupByWeek(generatePlan(athlete, settings).runs, settings.startDate)) {
        if (w.runs.some((r) => r.race) || w.totalKm < 15) continue;
        const hard = w.runs.reduce((s, r) => s + buildWorkout(r, paces).steps.filter((x) => x.kind === "work").reduce((a, x) => a + x.distanceKm * (x.repeat ?? 1), 0), 0);
        worst = Math.max(worst, hard / w.totalKm);
      }
    }
    expect(worst).toBeLessThanOrEqual(0.25);
  });
});

describe("hard work scales with the week (Daniels)", () => {
  it("threshold ~10%, intervals 8%, fast repetitions 5%, race pace by goal", () => {
    expect(sessionWorkCapKm("tempo", 50, 10)).toBe(5);
    expect(sessionWorkCapKm("vo2-1k", 50, 10)).toBe(4);
    expect(sessionWorkCapKm("speed", 50, 10)).toBe(2.5);
    expect(sessionWorkCapKm("race-pace", 60, 42.2)).toBe(12);
    expect(sessionWorkCapKm("tempo", 15, 10)).toBe(3); // floor: about 20 minutes of threshold
  });
  it("a session follows its cap", () => {
    const paces = recommendedPaces({ id: "a", name: "x", experience: "intermediate", currentWeeklyKm: 30, best5kMin: 25 });
    const work = buildQuality("vo2-1k", 10, paces, 3.2).steps.filter((x) => x.kind === "work").reduce((a, x) => a + x.distanceKm * (x.repeat ?? 1), 0);
    expect(work).toBeLessThanOrEqual(3.2);
  });
  it("two hard days share one budget; with no room for both, the long run turns easy", () => {
    const runs = [
      { id: "q", date: "2027-01-03", type: "quality" as const, session: "race-pace" as const, distanceKm: 8, maxWorkKm: 6 },
      { id: "l", date: "2027-01-06", type: "long" as const, longStyle: "race-blocks" as const, distanceKm: 8, maxWorkKm: 6 },
    ];
    fitHardBudget(runs);
    expect(runs[1].longStyle).toBeUndefined();
    expect(runs[0].maxWorkKm).toBe(3.2); // 20% of 16 km
  });
});

describe("phases: general first, specific last", () => {
  it("a long marathon plan: a short base, six race-specific weeks, a three-week taper", () => {
    const p = weekPhases(20, 42.2);
    expect(p.filter((x) => x === "base")).toHaveLength(4);
    expect(p.filter((x) => x === "peak")).toHaveLength(6);
    expect(p.slice(-3)).toEqual(["taper", "taper", "taper"]);
  });
  it("beginners get at least four base weeks before intervals", () => {
    expect(weekPhases(12, 10, "beginner").slice(0, 4)).toEqual(["base", "base", "base", "base"]);
    expect(weekPhases(12, 10).filter((x) => x === "base").length).toBeLessThan(4);
  });
});

describe("upgrading existing plans", () => {
  const athlete: Athlete = { id: "a", name: "x", experience: "intermediate", currentWeeklyKm: 30 };
  const settings: PlanSettings = { goalDistanceKm: 21.1, weeks: 12, startDate: "2027-01-03", weeklyKmMin: 30, weeklyKmMax: 35, weeklyTypes: ["recovery", "quality", "recovery", "long"] };
  const old = (() => {
    const p = generatePlan(athlete, settings, "o-");
    const { rulesVersion: _v, ...rest } = p.settings;
    return { ...p, settings: rest };
  })();
  const today = "2027-02-10";

  it("rebuilds from today on, stamps the version, and leaves the past as it was", () => {
    const up = upgradePlan(athlete, old, [], today, "n-")!;
    expect(up.settings.rulesVersion).toBe(PLAN_RULES_VERSION);
    expect(up.runs.filter((r) => r.date < today)).toEqual(old.runs.filter((r) => r.date < today));
    expect(up.runs.filter((r) => r.date >= today).every((r) => r.id.startsWith("n-"))).toBe(true);
    expect(up.runs.filter((r) => r.date >= today).length).toBe(old.runs.filter((r) => r.date >= today).length);
  });
  it("does nothing to a plan already on the current rules, and stamps a finished one only", () => {
    expect(upgradePlan(athlete, upgradePlan(athlete, old, [], today)!, [], today)).toBeNull();
    const done = upgradePlan(athlete, old, [], "2028-01-01")!;
    expect(done.runs).toEqual(old.runs);
    expect(done.settings.rulesVersion).toBe(PLAN_RULES_VERSION);
  });
  it("keeps workouts added by hand and ones already logged, without doubling the day", () => {
    const ahead = old.runs.find((r) => r.date >= "2027-02-15")!;
    const extra = { id: "hand1", date: "2027-02-20", type: "recovery" as const, distanceKm: 4 };
    const up = upgradePlan(athlete, { ...old, runs: [...old.runs, extra] }, [{ plannedRunId: ahead.id }], today, "n-")!;
    expect(up.runs.find((r) => r.id === "hand1")).toEqual(extra);
    expect(up.runs.find((r) => r.id === ahead.id)).toEqual(ahead);
    expect(up.runs.filter((r) => r.date === ahead.date)).toHaveLength(1);
  });
});
