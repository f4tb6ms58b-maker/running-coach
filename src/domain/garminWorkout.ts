import type { PlannedRun } from "./types";
import type { StepKind, Workout, WorkoutStep } from "./workouts";

/**
 * A structured workout in the shape of Garmin's Training API (workouts with segments and steps).
 *
 * TO VERIFY against the Training API spec in the Garmin Developer Portal once access is granted:
 * field names, enum values and units below follow Garmin's published workout model (distances in
 * metres, pace targets as speed in m/s), but the portal's spec is the authority.
 */
export type GarminIntensity = "WARMUP" | "ACTIVE" | "INTERVAL" | "RECOVERY" | "COOLDOWN";

export interface GarminStep {
  type: "WorkoutStep";
  stepOrder: number;
  intensity: GarminIntensity;
  description?: string;
  durationType: "DISTANCE";
  /** Metres. */
  durationValue: number;
  durationValueType: "METER";
  targetType: "PACE" | "OPEN";
  /** Speed in m/s: low is the slow end of the pace range, high the fast end. */
  targetValueLow?: number;
  targetValueHigh?: number;
}

export interface GarminRepeat {
  type: "WorkoutRepeatStep";
  stepOrder: number;
  repeatType: "REPEAT_UNTIL_STEPS_CMPLT";
  repeatValue: number;
  steps: GarminStep[];
}

export interface GarminWorkout {
  workoutName: string;
  description?: string;
  sport: "RUNNING";
  /** Our planned run id, so a re-send can find and replace what was sent before. */
  workoutSourceId: string;
  estimatedDistanceInMeters: number;
  segments: { segmentOrder: 1; sport: "RUNNING"; steps: (GarminStep | GarminRepeat)[] }[];
}

/** English step names: Garmin watches do not all draw Hebrew. */
const STEP_NAME: Record<StepKind, string> = { warmup: "Warm up", steady: "Run", work: "Fast", recover: "Recover", cooldown: "Cool down" };
const INTENSITY: Record<StepKind, GarminIntensity> = { warmup: "WARMUP", steady: "ACTIVE", work: "INTERVAL", recover: "RECOVERY", cooldown: "COOLDOWN" };
/** Limits we hold ourselves to (Garmin's own limits are TO VERIFY; these are well inside them). */
export const GARMIN_LIMITS = { nameChars: 64, descriptionChars: 500, steps: 50, repeat: 50, stepMeters: 100_000, totalMeters: 100_000 } as const;

/** Pace in sec/km to speed in m/s, three decimals. */
const speed = (secPerKm: number) => Math.round((1000 / secPerKm) * 1000) / 1000;

function garminStep(step: WorkoutStep, stepOrder: number): GarminStep {
  return {
    type: "WorkoutStep",
    stepOrder,
    intensity: INTENSITY[step.kind],
    description: STEP_NAME[step.kind],
    durationType: "DISTANCE",
    durationValue: Math.round(step.distanceKm * 1000),
    durationValueType: "METER",
    targetType: "PACE",
    targetValueLow: speed(step.pace.slowSecPerKm),
    targetValueHigh: speed(step.pace.fastSecPerKm),
  };
}

/**
 * A planned run as a Garmin workout. Consecutive steps with the same `repeat` become one
 * repeat block, as in the FIT export. Steps are numbered in the order a watch runs them.
 */
export function toGarminWorkout(run: PlannedRun, workout: Workout, name: string): GarminWorkout {
  const steps: (GarminStep | GarminRepeat)[] = [];
  let order = 1;
  for (let i = 0; i < workout.steps.length; i++) {
    const s = workout.steps[i];
    if (!s.repeat) {
      steps.push(garminStep(s, order++));
      continue;
    }
    const repeat: GarminRepeat = { type: "WorkoutRepeatStep", stepOrder: order++, repeatType: "REPEAT_UNTIL_STEPS_CMPLT", repeatValue: s.repeat, steps: [] };
    while (i < workout.steps.length && workout.steps[i].repeat === s.repeat) repeat.steps.push(garminStep(workout.steps[i++], order++));
    i--;
    steps.push(repeat);
  }
  const note = run.note?.trim();
  return {
    workoutName: name.slice(0, GARMIN_LIMITS.nameChars),
    ...(note ? { description: note.slice(0, GARMIN_LIMITS.descriptionChars) } : {}),
    sport: "RUNNING",
    workoutSourceId: run.id,
    estimatedDistanceInMeters: Math.round(workout.totalKm * 1000),
    segments: [{ segmentOrder: 1, sport: "RUNNING", steps }],
  };
}

/**
 * A short fingerprint of what is sent (the workout and its day). A planned run whose
 * fingerprint differs from the one sent was edited since: the app shows it as outdated.
 * FNV-1a over the JSON; the same in the browser and on the server.
 */
export function garminWorkoutHash(workout: GarminWorkout, date: string): string {
  const text = JSON.stringify([date, workout]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const hasOnly = (o: Record<string, unknown>, keys: string[]) => Object.keys(o).every((k) => keys.includes(k));
const STEP_KEYS = ["type", "stepOrder", "intensity", "description", "durationType", "durationValue", "durationValueType", "targetType", "targetValueLow", "targetValueHigh"];
const INTENSITIES: GarminIntensity[] = ["WARMUP", "ACTIVE", "INTERVAL", "RECOVERY", "COOLDOWN"];

function checkStep(v: unknown, at: string, problems: string[]): void {
  if (!isObj(v) || v.type !== "WorkoutStep" || !hasOnly(v, STEP_KEYS)) {
    problems.push(`${at}: not a step`);
    return;
  }
  if (!isNum(v.stepOrder, 1, 1000) || !INTENSITIES.includes(v.intensity as GarminIntensity)) problems.push(`${at}: order or intensity`);
  if (v.description !== undefined && (typeof v.description !== "string" || v.description.length > 40)) problems.push(`${at}: description`);
  if (v.durationType !== "DISTANCE" || v.durationValueType !== "METER" || !isNum(v.durationValue, 1, GARMIN_LIMITS.stepMeters)) problems.push(`${at}: distance`);
  if (v.targetType === "PACE") {
    // Between 1 m/s (16:40 per km) and 10 m/s (1:40 per km), slow end first.
    if (!isNum(v.targetValueLow, 1, 10) || !isNum(v.targetValueHigh, 1, 10) || v.targetValueLow > v.targetValueHigh) problems.push(`${at}: pace`);
  } else if (v.targetType !== "OPEN" || v.targetValueLow !== undefined || v.targetValueHigh !== undefined) problems.push(`${at}: target`);
}

/**
 * Checks a workout that arrives from outside (the server checks what the browser sends).
 * Returns the problems found; none means it is safe to pass on to Garmin.
 */
export function garminWorkoutProblems(v: unknown): string[] {
  const problems: string[] = [];
  if (!isObj(v) || !hasOnly(v, ["workoutName", "description", "sport", "workoutSourceId", "estimatedDistanceInMeters", "segments"])) return ["not a workout"];
  if (typeof v.workoutName !== "string" || !v.workoutName.trim() || v.workoutName.length > GARMIN_LIMITS.nameChars) problems.push("name");
  if (v.description !== undefined && (typeof v.description !== "string" || v.description.length > GARMIN_LIMITS.descriptionChars)) problems.push("description");
  if (v.sport !== "RUNNING") problems.push("sport");
  if (typeof v.workoutSourceId !== "string" || !/^[\w-]{1,80}$/.test(v.workoutSourceId)) problems.push("source id");
  if (!isNum(v.estimatedDistanceInMeters, 1, GARMIN_LIMITS.totalMeters)) problems.push("distance");
  const seg = Array.isArray(v.segments) && v.segments.length === 1 ? v.segments[0] : undefined;
  if (!isObj(seg) || seg.segmentOrder !== 1 || seg.sport !== "RUNNING" || !hasOnly(seg, ["segmentOrder", "sport", "steps"]) || !Array.isArray(seg.steps)) return [...problems, "segments"];
  let count = 0;
  seg.steps.forEach((s: unknown, i: number) => {
    if (isObj(s) && s.type === "WorkoutRepeatStep") {
      if (!hasOnly(s, ["type", "stepOrder", "repeatType", "repeatValue", "steps"]) || s.repeatType !== "REPEAT_UNTIL_STEPS_CMPLT" || !isNum(s.repeatValue, 1, GARMIN_LIMITS.repeat) || !isNum(s.stepOrder, 1, 1000)) problems.push(`step ${i + 1}: repeat`);
      const inner = Array.isArray(s.steps) ? s.steps : [];
      if (inner.length === 0) problems.push(`step ${i + 1}: empty repeat`);
      inner.forEach((c: unknown, j: number) => checkStep(c, `step ${i + 1}.${j + 1}`, problems));
      count += 1 + inner.length;
    } else {
      checkStep(s, `step ${i + 1}`, problems);
      count++;
    }
  });
  if (count === 0 || count > GARMIN_LIMITS.steps) problems.push("step count");
  return problems;
}
