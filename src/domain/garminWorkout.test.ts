import { describe, expect, it } from "vitest";
import { GARMIN_LIMITS, garminWorkoutHash, garminWorkoutProblems, toGarminWorkout, type GarminRepeat, type GarminStep } from "./garminWorkout";
import { recommendedPaces } from "./trainingPaces";
import type { Athlete, PlannedRun } from "./types";
import { buildWorkout } from "./workouts";

const athlete: Athlete = { id: "a", name: "x", experience: "intermediate", currentWeeklyKm: 25, best5kMin: 25 };
const paces = recommendedPaces(athlete);
const run = (over: Partial<PlannedRun> = {}): PlannedRun => ({ id: "run-1", date: "2026-12-22", type: "quality", session: "vo2-800", distanceKm: 9, ...over });
const map = (r: PlannedRun) => toGarminWorkout(r, buildWorkout(r, paces), "VO2 9km 22.12");

describe("toGarminWorkout", () => {
  it("maps warm-up, a repeat block and cool-down, numbered in running order", () => {
    const w = map(run());
    const steps = w.segments[0].steps;
    expect(steps.map((s) => s.type)).toEqual(["WorkoutStep", "WorkoutRepeatStep", "WorkoutStep"]);
    const rep = steps[1] as GarminRepeat;
    expect(rep.steps.map((s) => s.intensity)).toEqual(["INTERVAL", "RECOVERY"]);
    expect(rep.steps[0].durationValue).toBe(800);
    expect([steps[0].stepOrder, rep.stepOrder, rep.steps[0].stepOrder, rep.steps[1].stepOrder, steps[2].stepOrder]).toEqual([1, 2, 3, 4, 5]);
    expect(w.workoutSourceId).toBe("run-1");
    expect(w.estimatedDistanceInMeters).toBe(Math.round(buildWorkout(run(), paces).totalKm * 1000));
  });

  it("turns a pace range into a speed range, slow end low", () => {
    const r = run({ type: "recovery", session: undefined, distanceKm: 6 });
    const step = map(r).segments[0].steps[0] as GarminStep;
    const z = paces.zones.easy;
    expect(step.targetValueLow).toBeCloseTo(1000 / z.slowSecPerKm, 3);
    expect(step.targetValueHigh).toBeCloseTo(1000 / z.fastSecPerKm, 3);
    expect(step.targetValueLow!).toBeLessThan(step.targetValueHigh!);
    expect(step.intensity).toBe("ACTIVE");
  });

  it("carries the note, trimmed to the limit", () => {
    expect(map(run({ note: "  שמור על קצב  " })).description).toBe("שמור על קצב");
    expect(map(run({ note: "x".repeat(900) })).description).toHaveLength(GARMIN_LIMITS.descriptionChars);
    expect(map(run())).not.toHaveProperty("description");
  });

  it("produces workouts its own validator accepts, for every kind of run", () => {
    const sessions = ["tempo", "cruise", "vo2-1k", "vo2-800", "speed", "hills", "fartlek", "strides", "progression"] as const;
    for (const session of sessions) expect(garminWorkoutProblems(map(run({ session })))).toEqual([]);
    for (const longStyle of ["easy", "fast-finish", "steady", "race-blocks"] as const) {
      expect(garminWorkoutProblems(map(run({ type: "long", session: undefined, longStyle, distanceKm: 22 })))).toEqual([]);
    }
    expect(garminWorkoutProblems(map(run({ race: true, distanceKm: 21.1 })))).toEqual([]);
  });
});

describe("garminWorkoutHash", () => {
  it("is stable, and changes with the workout or the day", () => {
    const w = map(run());
    expect(garminWorkoutHash(w, "2026-12-22")).toBe(garminWorkoutHash(map(run()), "2026-12-22"));
    expect(garminWorkoutHash(w, "2026-12-23")).not.toBe(garminWorkoutHash(w, "2026-12-22"));
    expect(garminWorkoutHash(map(run({ distanceKm: 10 })), "2026-12-22")).not.toBe(garminWorkoutHash(w, "2026-12-22"));
    expect(garminWorkoutHash(w, "2026-12-22")).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe("garminWorkoutProblems", () => {
  const good = () => JSON.parse(JSON.stringify(map(run())));

  it("refuses unknown fields, bad paces and oversized workouts", () => {
    expect(garminWorkoutProblems(null)).toEqual(["not a workout"]);
    expect(garminWorkoutProblems({ ...good(), extra: 1 })).toEqual(["not a workout"]);
    const fastFirst = good();
    const s = fastFirst.segments[0].steps[0];
    [s.targetValueLow, s.targetValueHigh] = [s.targetValueHigh, s.targetValueLow];
    expect(garminWorkoutProblems(fastFirst)).toEqual(["step 1: pace"]);
    const tooMany = good();
    tooMany.segments[0].steps[1].repeatValue = 500;
    expect(garminWorkoutProblems(tooMany)).toContain("step 2: repeat");
    const huge = good();
    huge.segments[0].steps[0].durationValue = 1e9;
    expect(garminWorkoutProblems(huge)).toContain("step 1: distance");
    expect(garminWorkoutProblems({ ...good(), workoutSourceId: "../x" })).toContain("source id");
    expect(garminWorkoutProblems({ ...good(), segments: [] })).toContain("segments");
  });
});
