import { Decoder, Stream } from "@garmin/fitsdk";
import { describe, expect, it } from "vitest";
import { encodeWorkoutFit, fitCrc } from "./fitWorkout";
import { recommendedPaces } from "./trainingPaces";
import type { Athlete, PlannedRun } from "./types";
import { workoutFileName, workoutText } from "./workoutText";
import { buildWorkout } from "./workouts";

const athlete: Athlete = { id: "a", name: "x", experience: "intermediate", currentWeeklyKm: 25, best5kMin: 25 };
const paces = recommendedPaces(athlete);
const run = (type: PlannedRun["type"], distanceKm: number, session?: PlannedRun["session"]): PlannedRun => ({ id: "r", date: "2026-12-21", type, distanceKm, ...(session ? { session } : {}) });

function decode(bytes: Uint8Array) {
  const decoder = new Decoder(Stream.fromByteArray(Array.from(bytes)));
  expect(decoder.isFIT()).toBe(true);
  expect(decoder.checkIntegrity()).toBe(true);
  const { messages, errors } = decoder.read();
  expect(errors).toEqual([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return messages as Record<string, any[]>;
}

describe("encodeWorkoutFit", () => {
  const created = Date.UTC(2026, 11, 20, 8, 0, 0);

  it("writes a valid workout file that Garmin's SDK decodes", () => {
    const m = decode(encodeWorkoutFit(buildWorkout(run("quality", 8, "tempo"), paces), "Tempo 8km", created));
    expect(m.fileIdMesgs[0].type).toBe("workout");
    expect(m.workoutMesgs[0].sport).toBe("running");
    expect(m.workoutMesgs[0].wktName).toBe("Tempo 8km");
    expect(m.workoutMesgs[0].numValidSteps).toBe(3);
  });

  it("encodes distance steps with a pace window as a speed target", () => {
    const workout = buildWorkout(run("quality", 8, "tempo"), paces);
    const steps = decode(encodeWorkoutFit(workout, "T", created)).workoutStepMesgs;
    expect(steps.map((s) => s.intensity)).toEqual(["warmup", "active", "cooldown"]);
    const tempo = steps[1];
    expect(tempo.durationType).toBe("distance");
    expect(tempo.durationDistance).toBeCloseTo(workout.steps[1].distanceKm * 1000, 0);
    expect(tempo.targetType).toBe("speed");
    // slow end of the pace range = low speed, fast end = high speed (m/s)
    expect(tempo.customTargetSpeedLow).toBeCloseTo(1000 / paces.zones.threshold.slowSecPerKm, 2);
    expect(tempo.customTargetSpeedHigh).toBeCloseTo(1000 / paces.zones.threshold.fastSecPerKm, 2);
  });

  it("loops intervals with a repeat step", () => {
    const workout = buildWorkout(run("quality", 8, "vo2-1k"), paces);
    const reps = workout.steps.find((s) => s.kind === "work")!.repeat;
    const steps = decode(encodeWorkoutFit(workout, "I", created)).workoutStepMesgs;
    expect(steps).toHaveLength(5); // warm-up, fast, recover, repeat, cool-down
    expect(steps[1].intensity).toBe("active");
    expect(steps[2].intensity).toBe("recovery");
    expect(steps[3].durationType).toBe("repeatUntilStepsCmplt");
    expect(steps[3].durationStep).toBe(1);
    expect(steps[3].repeatSteps).toBe(reps);
  });

  it("stamps the creation time", () => {
    const m = decode(encodeWorkoutFit(buildWorkout(run("recovery", 5), paces), "E", created));
    expect(new Date(m.fileIdMesgs[0].timeCreated).getTime()).toBe(created);
  });

  it("computes the FIT CRC (known vector)", () => {
    // CRC of the ASCII bytes "123456789" with the FIT algorithm (CRC-16/ARC)
    expect(fitCrc(new TextEncoder().encode("123456789"))).toBe(0xbb3d);
  });
});

describe("workoutText", () => {
  it("lists steps with paces and folds repeats into one line", () => {
    const text = workoutText("אינטרוולים · 21.12", buildWorkout(run("quality", 8, "vo2-1k"), paces));
    const lines = text.split("\n");
    expect(lines[0]).toBe("אינטרוולים · 21.12");
    expect(lines[1]).toMatch(/^1\. חימום 1\.5 ק"מ בקצב \d:\d\d–\d:\d\d$/);
    expect(lines[2]).toMatch(/^2\. \d+× \(מהיר 1 ק"מ בקצב .+ \+ ג'וג 400 מ' בקצב .+\)$/);
    expect(lines[3]).toMatch(/^3\. שחרור/);
    expect(lines.at(-1)).toContain('סה"כ');
  });

  it("names files in ASCII", () => {
    expect(workoutFileName("2026-12-21", "tempo")).toBe("2026-12-21-tempo.fit");
  });
});
