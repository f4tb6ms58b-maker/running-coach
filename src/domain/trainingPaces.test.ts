import { describe, expect, it } from "vitest";
import { actualFiveKSec, bmi, estimateFiveKSec } from "./fiveKEstimate";
import { assessGoal } from "./raceProjection";
import { CAUTION_EXTRA_SEC, classifyPace, recommendedPaces } from "./trainingPaces";
import type { PaceZone } from "./qualitySessions";
import type { Athlete } from "./types";
import { paceAtIntensity, vdotFromRace } from "./vdot";

const base: Athlete = { id: "a", name: "x", experience: "intermediate", currentWeeklyKm: 20, age: 30 };

describe("vdot", () => {
  it("matches published Daniels values", () => {
    expect(vdotFromRace(5, 20 * 60)).toBeCloseTo(49.8, 0);
    expect(vdotFromRace(5, 25 * 60)).toBeCloseTo(38.3, 0);
  });

  it("gives Daniels-like threshold and interval paces for VDOT 50", () => {
    // Daniels' tables: T ≈ 4:15/km, I ≈ 3:55/km
    expect(Math.abs(paceAtIntensity(50, 0.88) - 255)).toBeLessThan(6);
    expect(Math.abs(paceAtIntensity(50, 1.0) - 235)).toBeLessThan(6);
  });

  it("inverts: running at 100% of a race's VO2 cost is faster than the 5k pace held for 25 minutes", () => {
    expect(paceAtIntensity(vdotFromRace(5, 1500), 1)).toBeLessThan(300);
  });
});

describe("recommendedPaces", () => {
  const order: Exclude<PaceZone, "race">[] = ["recovery", "easy", "marathon", "threshold", "interval", "repetition"];

  it("orders run types from slowest to fastest", () => {
    const p = recommendedPaces({ ...base, best5kMin: 25 }).zones;
    for (let i = 1; i < order.length; i++) {
      expect(p[order[i]].fastSecPerKm).toBeLessThan(p[order[i - 1]].fastSecPerKm);
    }
    expect(p.long.slowSecPerKm).toBeLessThanOrEqual(p.easy.slowSecPerKm);
  });

  it("returns valid ranges rounded to 5 seconds", () => {
    const p = recommendedPaces({ ...base, best5kMin: 27.3 }).zones;
    for (const r of Object.values(p)) {
      expect(r.fastSecPerKm).toBeLessThan(r.slowSecPerKm);
      expect(r.fastSecPerKm % 5).toBe(0);
      expect(r.slowSecPerKm % 5).toBe(0);
    }
  });

  it("a faster 5k gives faster paces for every type", () => {
    const slow = recommendedPaces({ ...base, best5kMin: 30 }).zones;
    const fast = recommendedPaces({ ...base, best5kMin: 20 }).zones;
    for (const t of Object.keys(slow) as PaceZone[]) {
      expect(fast[t].fastSecPerKm).toBeLessThan(slow[t].fastSecPerKm);
    }
  });

  it("puts tempo for a 25:00 runner around 5:15/km", () => {
    const tempo = recommendedPaces({ ...base, best5kMin: 25 }).zones.threshold;
    expect(tempo.fastSecPerKm).toBeGreaterThanOrEqual(305);
    expect(tempo.fastSecPerKm).toBeLessThanOrEqual(320);
  });

  it("uses the real 5k time when given, and an estimate otherwise", () => {
    expect(recommendedPaces({ ...base, best5kMin: 25 }).source).toBe("fiveK");
    const est = recommendedPaces(base);
    expect(est.source).toBe("estimate");
    expect(Math.abs(est.fiveKSec - 28 * 60)).toBeLessThanOrEqual(1);
  });

  it("ignores an implausible 5k time", () => {
    expect(recommendedPaces({ ...base, best5kMin: 3 }).source).toBe("estimate");
  });

  it("widens only the easy types for beginners, older or high-BMI athletes", () => {
    const normal = recommendedPaces({ ...base, best5kMin: 30 });
    const older = recommendedPaces({ ...base, best5kMin: 30, age: 55 });
    expect(normal.cautionReasons).toEqual([]);
    expect(older.cautionReasons).toEqual(["age"]);
    expect(older.zones.easy.slowSecPerKm - normal.zones.easy.slowSecPerKm).toBeGreaterThanOrEqual(CAUTION_EXTRA_SEC - 5);
    expect(older.zones.easy.fastSecPerKm).toBe(normal.zones.easy.fastSecPerKm);
    expect(older.zones.threshold).toEqual(normal.zones.threshold);

    const heavy = recommendedPaces({ ...base, weightKg: 100, heightCm: 175, experience: "beginner" });
    expect(heavy.cautionReasons).toEqual(["beginner", "bmi"]);
  });
});

describe("fiveKEstimate", () => {
  it("computes BMI only when weight and height exist", () => {
    expect(bmi({ weightKg: 70, heightCm: 175 })).toBeCloseTo(22.9, 1);
    expect(bmi({ weightKg: 70 })).toBeUndefined();
  });

  it("slows the estimate with age and high BMI", () => {
    const young = estimateFiveKSec(base);
    expect(estimateFiveKSec({ ...base, age: 55 })).toBeGreaterThan(young);
    expect(estimateFiveKSec({ ...base, weightKg: 100, heightCm: 170 })).toBeGreaterThan(young);
    expect(estimateFiveKSec({ ...base, experience: "advanced" })).toBeLessThan(young);
  });

  it("accepts only plausible real times", () => {
    expect(actualFiveKSec({ ...base, best5kMin: 24.5 })).toBe(1470);
    expect(actualFiveKSec({ ...base, best5kMin: 200 })).toBeUndefined();
  });
});

describe("assessGoal", () => {
  it("rates goals against the projection", () => {
    expect(assessGoal(3120, 10, 52).verdict).toBe("realistic");
    expect(assessGoal(3120, 10, 45).verdict).toBe("ambitious");
    expect(assessGoal(3120, 10, 60).verdict).toBe("conservative");
    expect(assessGoal(3120, 10, 50).goalPaceSecPerKm).toBe(300);
  });
});

describe("classifyPace", () => {
  const range = { fastSecPerKm: 360, slowSecPerKm: 400 };
  it("classifies with a small tolerance", () => {
    expect(classifyPace(380, range)).toBe("inRange");
    expect(classifyPace(356, range)).toBe("inRange");
    expect(classifyPace(340, range)).toBe("fast");
    expect(classifyPace(420, range)).toBe("slow");
  });
});
