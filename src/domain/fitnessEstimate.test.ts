import { describe, expect, it } from "vitest";
import { TEMPO_MAX_GAIN, baselineFitness, estimateFitness, runEvidence } from "./fitnessEstimate";
import { predictRaceTimeSec, predictRaces } from "./raceProjection";
import { recentWeeklyKm } from "./trainingLoad";
import { recommendedPaces } from "./trainingPaces";
import type { Athlete, CompletedRun, PlannedRun } from "./types";
import { vdotFromRace } from "./vdot";

const athlete: Athlete = { id: "a", name: "x", experience: "intermediate", currentWeeklyKm: 20, best5kMin: 25 };
const today = "2026-12-20";
const planned: PlannedRun[] = [
  { id: "t1", date: "2026-12-15", type: "quality", session: "tempo", distanceKm: 5 },
  { id: "e1", date: "2026-12-16", type: "recovery", distanceKm: 6 },
  { id: "i1", date: "2026-12-17", type: "quality", session: "vo2-1k", distanceKm: 6 },
];

function run(partial: Partial<CompletedRun> & Pick<CompletedRun, "distanceKm" | "durationSec">): CompletedRun {
  return { id: Math.random().toString(36), date: "2026-12-15", ...partial };
}

describe("predictRaceTimeSec", () => {
  it("matches Daniels' equivalent performances for VDOT 50", () => {
    expect(Math.abs(predictRaceTimeSec(50, 5) - (19 * 60 + 57))).toBeLessThan(10);
    expect(Math.abs(predictRaceTimeSec(50, 10) - (41 * 60 + 21))).toBeLessThan(15);
    expect(Math.abs(predictRaceTimeSec(50, 21.1) - (91 * 60 + 35))).toBeLessThan(30);
    expect(Math.abs(predictRaceTimeSec(50, 42.2) - (190 * 60 + 49))).toBeLessThan(60);
  });

  it("is the inverse of vdotFromRace", () => {
    expect(predictRaceTimeSec(vdotFromRace(10, 3000), 10)).toBeCloseTo(3000, -1);
  });
});

describe("predictRaces", () => {
  it("predicts all four distances, slower pace for longer races", () => {
    const p = predictRaces(45, 50);
    expect(p.map((r) => r.distanceKm)).toEqual([5, 10, 21.1, 42.2]);
    for (let i = 1; i < p.length; i++) expect(p[i].paceSecPerKm).toBeGreaterThan(p[i - 1].paceSecPerKm);
    expect(p.every((r) => !r.lowVolume)).toBe(true);
  });

  it("flags half and full marathon when weekly volume is low", () => {
    const p = predictRaces(45, 20);
    expect(p.map((r) => r.lowVolume)).toEqual([false, false, true, true]);
    expect(predictRaces(45, 30).map((r) => r.lowVolume)).toEqual([false, false, false, true]);
  });
});

describe("estimateFitness", () => {
  const base = baselineFitness(athlete).vdot;

  it("stays at the baseline with no runs", () => {
    const f = estimateFitness(athlete, [], planned, today);
    expect(f.vdot).toBe(base);
    expect(f.evidence).toBeUndefined();
    expect(f.baselineSource).toBe("fiveK");
  });

  it("is raised by a faster race-like effort, uncapped", () => {
    const race = run({ distanceKm: 10, durationSec: 47 * 60 }); // free run, faster than a 25:00 5k projects
    const f = estimateFitness(athlete, [race], planned, today);
    expect(f.vdot).toBeCloseTo(vdotFromRace(10, 47 * 60));
    expect(f.vdot).toBeGreaterThan(base * 1.05);
    expect(f.evidence?.method).toBe("effort");
  });

  it("ignores a run marked done without being measured", () => {
    const marked = run({ plannedRunId: "t1", distanceKm: 10, durationSec: 47 * 60, unmeasured: true });
    expect(estimateFitness(athlete, [marked], planned, today).vdot).toBe(base);
  });

  it("is not lowered by slow easy runs", () => {
    const easy = run({ plannedRunId: "e1", distanceKm: 6, durationSec: 6 * 7 * 60 });
    expect(estimateFitness(athlete, [easy], planned, today).vdot).toBe(base);
  });

  it("reads a comfortable tempo run as threshold pace", () => {
    // 5 km at 4:55/km: faster than the 25:00 runner's ~5:15 tempo
    const tempo = run({ plannedRunId: "t1", distanceKm: 5, durationSec: 5 * 295, feel: 4 });
    const f = estimateFitness(athlete, [tempo], planned, today);
    expect(f.vdot).toBeGreaterThan(base);
    expect(f.evidence?.method).toBe("tempo");
  });

  it("caps a tempo reading at 5% above proven fitness", () => {
    const tooFast = run({ plannedRunId: "t1", distanceKm: 6, durationSec: 6 * 240, feel: 3 });
    const f = estimateFitness(athlete, [tooFast], planned, today);
    expect(f.vdot).toBeCloseTo(vdotFromRace(6, 6 * 240) * (1 + TEMPO_MAX_GAIN));
  });

  it("ignores a tempo that felt hard, keeping only its effort floor", () => {
    const hard = run({ plannedRunId: "t1", distanceKm: 5, durationSec: 5 * 295, feel: 2 });
    expect(runEvidence(hard, { type: "quality", session: "tempo" }).map((e) => e.method)).toEqual(["effort"]);
  });

  it("does not read interval sessions as threshold pace", () => {
    const intervals = run({ plannedRunId: "i1", distanceKm: 6, durationSec: 6 * 280 });
    expect(runEvidence(intervals, { type: "quality", session: "vo2-1k" }).map((e) => e.method)).toEqual(["effort"]);
  });

  it("ignores runs older than 6 weeks and future dates", () => {
    const old = run({ date: "2026-11-01", distanceKm: 10, durationSec: 40 * 60 });
    const future = run({ date: "2026-12-25", distanceKm: 10, durationSec: 40 * 60 });
    expect(estimateFitness(athlete, [old, future], planned, today).vdot).toBe(base);
  });

  it("ignores implausible entries (typos)", () => {
    const typo = run({ distanceKm: 10, durationSec: 20 * 60 }); // 2:00/km
    const tooShort = run({ distanceKm: 1, durationSec: 3 * 60 });
    expect(estimateFitness(athlete, [typo, tooShort], planned, today).vdot).toBe(base);
  });

  it("feeds the updated fitness into training paces", () => {
    const race = run({ distanceKm: 10, durationSec: 47 * 60 });
    const f = estimateFitness(athlete, [race], planned, today);
    const before = recommendedPaces(athlete);
    const after = recommendedPaces(athlete, f);
    expect(after.source).toBe("runs");
    expect(after.zones.threshold.fastSecPerKm).toBeLessThan(before.zones.threshold.fastSecPerKm);
    expect(after.fiveKSec).toBeLessThan(25 * 60);
  });
});

describe("recentWeeklyKm", () => {
  it("averages the last 4 weeks", () => {
    const runs = [
      run({ date: "2026-12-20", distanceKm: 20, durationSec: 7200 }),
      run({ date: "2026-11-30", distanceKm: 20, durationSec: 7200 }),
      run({ date: "2026-11-01", distanceKm: 50, durationSec: 7200 }), // too old
    ];
    expect(recentWeeklyKm(runs, today)).toBe(10);
  });
});
