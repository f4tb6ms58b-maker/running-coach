import { describe, expect, it } from "vitest";
import { baselineFitness, estimateFitness } from "./fitnessEstimate";
import { generatePlan, rebuildPlan, weekDistances, weeksUntil } from "./planGenerator";
import { recommendedPaces } from "./trainingPaces";
import type { Athlete, PlanSettings } from "./types";
import { MAX_RANGE_SPREAD_KM, longRunCapKm, rangeVolumes } from "./weeklyVolume";
import { buildLong, buildWorkout } from "./workouts";

const athlete: Athlete = { id: "a", name: "דנה", experience: "intermediate", currentWeeklyKm: 30 };
const settings: PlanSettings = {
  goalDistanceKm: 21.1,
  weeks: 12,
  startDate: "2027-01-03",
  weeklyKmMin: 30,
  weeklyKmMax: 35,
  weeklyTypes: ["recovery", "quality", "recovery", "long"],
};

describe("weekly range", () => {
  const v = rangeVolumes(30, 35, 12, 21.1);
  it("builds from the bottom of the range to the top", () => {
    const builds = v.filter((w) => w.kind === "build").map((w) => w.km);
    expect(builds[0]).toBe(30);
    expect(builds.at(-1)).toBe(35);
    for (let i = 1; i < builds.length; i++) expect(builds[i]).toBeGreaterThanOrEqual(builds[i - 1]);
  });
  it("keeps lighter weeks and the taper below the range", () => {
    expect(v[3].kind).toBe("recovery");
    expect(v[3].km).toBeLessThan(30);
    expect(v.slice(-2).map((w) => w.kind)).toEqual(["taper", "taper"]);
  });
  it("never spreads more than the allowed range", () => expect(MAX_RANGE_SPREAD_KM).toBe(5));
});

describe("long and quality runs grow gradually", () => {
  const plan = generatePlan(athlete, settings, "t-");
  const longs = plan.runs.filter((r) => r.type === "long");
  const quality = plan.runs.filter((r) => r.type === "quality");
  it("the long run gets longer over the build weeks", () => {
    const build = [0, 1, 2, 4, 5, 6, 8, 9].map((i) => longs[i].distanceKm);
    for (let i = 1; i < build.length; i++) expect(build[i]).toBeGreaterThan(build[i - 1]);
    expect(build.at(-1)! - build[0]).toBeGreaterThan(3); // 10 → 13.6 km on 30–35 km a week
  });
  it("quality sessions get longer too", () => {
    expect(quality[6].distanceKm).toBeGreaterThan(quality[0].distanceKm);
  });
  it("long runs vary in style", () => {
    const styles = new Set(longs.map((r) => r.longStyle ?? "easy"));
    expect(styles.size).toBeGreaterThanOrEqual(3);
    expect(longs[3].longStyle).toBeUndefined(); // lighter week: easy
  });
  it("caps the long run by the goal", () => {
    const big = weekDistances({ km: 80, kind: "build", progress: 1 }, ["recovery", "long"], 10);
    expect(big[1]).toBe(longRunCapKm(10));
    // the rest goes to the other run, but never past the long run itself
    expect(big[0]).toBe(big[1]);
  });
  it("weekly km stay within the range on build weeks", () => {
    const week1 = plan.runs.filter((r) => r.date < "2027-01-10").reduce((s, r) => s + r.distanceKm, 0);
    expect(week1).toBeCloseTo(30, 0);
  });
});

describe("race date", () => {
  const race: PlanSettings = { ...settings, raceName: "מרתון ירושלים", raceDate: "2027-03-12" };
  it("counts the weeks to race day", () => {
    expect(weeksUntil("2027-01-03", "2027-03-12")).toBe(10); // 68 days
    expect(weeksUntil("2027-01-03", "2027-03-14")).toBe(10); // 70 days: race the day after week 10
  });
  it("ends the plan with the race itself", () => {
    const plan = generatePlan(athlete, { ...race, weeks: weeksUntil(race.startDate, race.raceDate!) }, "r-");
    const last = plan.runs.at(-1)!;
    expect(last).toMatchObject({ date: "2027-03-12", race: true, distanceKm: 21.1, note: "מרתון ירושלים" });
    expect(plan.runs.filter((r) => r.date >= "2027-03-11" && !r.race)).toEqual([]);
  });
  it("keeps a taper before the race", () => {
    const s = { ...race, raceDate: "2027-03-14", weeks: weeksUntil(race.startDate, "2027-03-14") };
    const plan = generatePlan(athlete, s, "r-");
    const km = (from: string, to: string) => plan.runs.filter((r) => !r.race && r.date >= from && r.date < to).reduce((t, r) => t + r.distanceKm, 0);
    expect(km("2027-03-07", "2027-03-14")).toBeLessThan(km("2027-02-21", "2027-02-28"));
  });
});

describe("updating a plan", () => {
  const old = generatePlan(athlete, settings, "old-");
  it("keeps the weeks that already happened", () => {
    const fresh = generatePlan(athlete, { ...settings, weeklyKmMin: 35, weeklyKmMax: 40 }, "new-");
    const next = rebuildPlan(old, fresh, "2027-01-20");
    expect(next.runs.filter((r) => r.date < "2027-01-20").every((r) => r.id.startsWith("old-"))).toBe(true);
    expect(next.runs.filter((r) => r.date >= "2027-01-20").every((r) => r.id.startsWith("new-"))).toBe(true);
    expect(next.settings.weeklyKmMax).toBe(40);
  });
});

describe("fitness from a recent run of any distance", () => {
  it("uses the run, not the experience guess", () => {
    const f = baselineFitness({ ...athlete, baseRun: { distanceKm: 10, timeSec: 50 * 60 } });
    expect(f.baselineSource).toBe("run");
    expect(f.vdot).toBeGreaterThan(40);
    expect(f.vdot).toBeLessThan(42);
  });
  it("a fast stretch inside a watch run lifts fitness", () => {
    const base = { ...athlete, baseRun: { distanceKm: 10, timeSec: 55 * 60 } };
    const run = { id: "x", date: "2027-01-10", distanceKm: 12, durationSec: 70 * 60, best: { distanceKm: 5, durationSec: 22 * 60 } };
    const f = estimateFitness(base, [run], [], "2027-01-12");
    expect(f.evidence?.method).toBe("best");
    expect(f.vdot).toBeGreaterThan(baselineFitness(base).vdot);
  });
});

describe("long run workouts", () => {
  const paces = recommendedPaces(athlete, undefined, 21.1);
  it("keep the planned distance in every style", () => {
    for (const style of ["easy", "fast-finish", "steady", "race-blocks"] as const) {
      expect(buildLong(style, 18, paces).totalKm).toBeCloseTo(18, 1);
    }
  });
  it("race blocks run at race pace", () => {
    const w = buildLong("race-blocks", 18, paces);
    expect(w.steps.some((s) => s.pace === paces.zones.race && (s.repeat ?? 1) >= 1)).toBe(true);
  });
  it("race day is the race at race pace", () => {
    const w = buildWorkout({ id: "r", date: "2027-03-12", type: "long", race: true, distanceKm: 21.1 }, paces);
    expect(w.steps).toHaveLength(1);
    expect(w.steps[0].pace).toBe(paces.zones.race);
  });
});
