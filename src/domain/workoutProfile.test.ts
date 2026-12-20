import { describe, expect, it } from "vitest";
import { recommendedPaces } from "./trainingPaces";
import type { PlannedRun } from "./types";
import { workoutProfile } from "./workoutProfile";
import { buildWorkout } from "./workouts";

const paces = recommendedPaces({ id: "a", name: "x", experience: "intermediate", currentWeeklyKm: 25, best5kMin: 25 });
const profile = (r: Partial<PlannedRun>) => {
  const run = { id: "r", date: "2026-12-21", type: "quality", distanceKm: 8, ...r } as PlannedRun;
  return workoutProfile(buildWorkout(run, paces), paces);
};

describe("workoutProfile", () => {
  it("unrolls repeats and keeps the order", () => {
    const p = profile({ session: "vo2-800" });
    expect(p[0].kind).toBe("warmup");
    expect(p.at(-1)!.kind).toBe("cooldown");
    const middle = p.slice(1, -1).map((b) => b.kind);
    expect(middle.slice(0, 4)).toEqual(["work", "recover", "work", "recover"]);
  });

  it("makes widths add up to the whole run", () => {
    for (const session of ["tempo", "speed", "strides", "progression"] as const) {
      const sum = profile({ session }).reduce((s, b) => s + b.share, 0);
      expect(sum).toBeCloseTo(1, 6);
    }
  });

  it("draws hard parts taller than easy ones, within 0–1", () => {
    const p = profile({ session: "speed" });
    const work = p.find((b) => b.kind === "work")!.intensity;
    const warm = p[0].intensity;
    expect(work).toBeGreaterThan(warm);
    p.forEach((b) => {
      expect(b.intensity).toBeGreaterThan(0);
      expect(b.intensity).toBeLessThanOrEqual(1);
    });
    const easy = profile({ type: "recovery", session: undefined });
    expect(easy).toHaveLength(1);
    expect(easy[0].intensity).toBeLessThan(0.4);
  });
});
