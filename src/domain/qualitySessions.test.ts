import { Decoder, Stream } from "@garmin/fitsdk";
import { describe, expect, it } from "vitest";
import { encodeWorkoutFit } from "./fitWorkout";
import { generatePlan } from "./planGenerator";
import { QUALITY_SESSIONS, chooseSessions, normalizePlan, normalizeRun, runTitle, weekPhases } from "./qualitySessions";
import { recommendedPaces } from "./trainingPaces";
import type { Athlete, PlannedRun, TrainingPlan } from "./types";
import { buildQuality } from "./workouts";

const athlete: Athlete = { id: "a", name: "x", experience: "intermediate", currentWeeklyKm: 30, best5kMin: 24 };

describe("weekPhases", () => {
  it("goes base → build → peak → taper", () => {
    const p = weekPhases(12, 21.1);
    expect(p[0]).toBe("base");
    expect(p.slice(-2)).toEqual(["taper", "taper"]);
    expect(p).toContain("build");
    expect(p).toContain("peak");
    // never goes back to an earlier phase
    const order = ["base", "build", "peak", "taper"];
    for (let i = 1; i < p.length; i++) expect(order.indexOf(p[i])).toBeGreaterThanOrEqual(order.indexOf(p[i - 1]));
  });

  it("keeps a one-week taper for short plans and 5/10 km", () => {
    expect(weekPhases(8, 10).filter((x) => x === "taper")).toHaveLength(1);
  });
});

describe("chooseSessions", () => {
  it("changes the quality session from week to week", () => {
    const weeks = chooseSessions(["recovery", "quality", "long"], 12, 10, "intermediate").map((w) => w[1]!);
    for (let i = 1; i < weeks.length; i++) expect(weeks[i]).not.toBe(weeks[i - 1]);
    expect(new Set(weeks).size).toBeGreaterThanOrEqual(8);
  });

  it("gives two different sessions when a week has two quality runs", () => {
    for (const week of chooseSessions(["recovery", "quality", "recovery", "quality", "long"], 10, 21.1, "advanced")) {
      expect(week[1]).toBeDefined();
      expect(week[1]).not.toBe(week[3]);
    }
  });

  it("works toward the race: race pace in the last weeks", () => {
    const weeks = chooseSessions(["recovery", "quality", "long"], 12, 21.1, "intermediate").map((w) => w[1]);
    expect(weeks.slice(-4)).toContain("race-pace");
  });

  it("leaves recovery and long runs without a session", () => {
    const [week] = chooseSessions(["recovery", "quality", "long"], 4, 10, "beginner");
    expect(week[0]).toBeUndefined();
    expect(week[2]).toBeUndefined();
  });
});

describe("buildQuality", () => {
  const paces = recommendedPaces(athlete, undefined, 10);

  it.each(QUALITY_SESSIONS)("%s: adds up to the planned distance and has a hard part", (session) => {
    for (const km of [5, 8, 12]) {
      const w = buildQuality(session, km, paces);
      expect(Math.abs(w.totalKm - km)).toBeLessThanOrEqual(0.6);
      expect(w.steps.some((s) => s.kind === "work")).toBe(true);
      for (const s of w.steps) {
        expect(s.distanceKm).toBeGreaterThan(0);
        expect(s.pace.fastSecPerKm).toBeLessThan(s.pace.slowSecPerKm);
      }
    }
  });

  it.each(QUALITY_SESSIONS)("%s: makes a FIT file Garmin's SDK reads", (session) => {
    const bytes = encodeWorkoutFit(buildQuality(session, 9, paces), "Q", Date.UTC(2026, 11, 20));
    const decoder = new Decoder(Stream.fromByteArray(Array.from(bytes)));
    expect(decoder.checkIntegrity()).toBe(true);
    expect(decoder.read().errors).toEqual([]);
  });

  it("caps the hard part on long quality days", () => {
    const w = buildQuality("tempo", 20, paces);
    expect(w.steps.find((s) => s.kind === "work")!.distanceKm).toBeLessThanOrEqual(8);
    expect(w.totalKm).toBeCloseTo(20, 0);
  });

  it("uses the goal race's pace for race-pace work", () => {
    const half = recommendedPaces(athlete, undefined, 21.1);
    const five = recommendedPaces(athlete, undefined, 5);
    expect(half.zones.race.fastSecPerKm).toBeGreaterThan(five.zones.race.fastSecPerKm);
    expect(buildQuality("race-pace", 10, half).steps.find((s) => s.kind === "work")!.pace).toEqual(half.zones.race);
  });
});

describe("generatePlan with quality sessions", () => {
  it("gives every quality run a session, and only those", () => {
    const plan = generatePlan(athlete, { goalDistanceKm: 10, weeks: 10, startDate: "2026-12-20", weeklyTypes: ["recovery", "quality", "recovery", "long"] });
    for (const r of plan.runs) expect(Boolean(r.session)).toBe(r.type === "quality");
  });
});

describe("old plans", () => {
  const old = (type: string): PlannedRun => ({ id: "r", date: "2026-12-20", type: type as PlannedRun["type"], distanceKm: 6 });

  it("reads easy/tempo/intervals as the new types", () => {
    expect(normalizeRun(old("easy"))).toMatchObject({ type: "recovery" });
    expect(normalizeRun(old("tempo"))).toMatchObject({ type: "quality", session: "tempo" });
    expect(normalizeRun(old("intervals"))).toMatchObject({ type: "quality", session: "vo2-1k" });
    expect(normalizeRun(old("long"))).toEqual(old("long"));
    expect(normalizeRun(old("recovery"))).toEqual(old("recovery"));
  });

  it("converts a whole plan, settings included", () => {
    const plan = { athleteId: "a", settings: { goalDistanceKm: 10, weeks: 1, startDate: "2026-12-20", weeklyTypes: ["easy", "tempo", "long"] }, runs: [old("intervals")] } as unknown as TrainingPlan;
    const p = normalizePlan(plan);
    expect(p.settings.weeklyTypes).toEqual(["recovery", "quality", "long"]);
    expect(p.runs[0].type).toBe("quality");
  });

  it("names runs by their session", () => {
    expect(runTitle({ type: "quality", session: "ladder" })).toBe("פירמידה");
    expect(runTitle({ type: "long" })).toBe("ריצה ארוכה");
  });
});
