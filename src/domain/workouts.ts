import type { PaceRange, TrainingPaces } from "./trainingPaces";
import type { LongStyle, PlannedRun, QualitySession } from "./types";
import { SESSION_INFO } from "./qualitySessions";

export type StepKind = "warmup" | "steady" | "work" | "recover" | "cooldown";

export interface WorkoutStep {
  kind: StepKind;
  distanceKm: number;
  pace: PaceRange;
  /** For repeated work: how many times work+recover is run. */
  repeat?: number;
  /** Hebrew name when the kind alone says too little, e.g. "בעלייה". */
  label?: string;
}

export interface Workout {
  steps: WorkoutStep[];
  totalKm: number;
}

const WARMUP_KM = 1.5;
const COOLDOWN_KM = 1;
/** Caps on the hard part of a session (km), so a long quality day does not turn into a race. */
const MAX_WORK_KM = { threshold: 10, tempo: 8, interval: 8, repetition: 5, hills: 3, race: 12 };
const round1 = (n: number) => Math.round(n * 10) / 10;
const total = (steps: WorkoutStep[]) => round1(steps.reduce((sum, s) => sum + s.distanceKm * (s.repeat ?? 1), 0));

/**
 * Most km of hard running in one session, from the week's volume (Daniels' limits):
 * threshold about 10% of the week, VO2max intervals 8% (at most 10 km), fast repetitions 5%
 * (at most 8 km), marathon pace 20% (at most 29 km). Race-pace work for the goal sits between,
 * by distance. Each has a floor so a low-mileage week still gets a real session (Daniels'
 * "or 20 minutes" for threshold).
 */
export function sessionWorkCapKm(session: QualitySession, weekKm: number, goalKm: number): number {
  const share = (pct: number, floor: number, max: number) => round1(Math.min(max, Math.max(floor, weekKm * pct)));
  if (session === "race-pace") {
    if (goalKm >= 42) return share(0.2, 4, 16);
    if (goalKm >= 21) return share(0.15, 3, 12);
    if (goalKm >= 10) return share(0.1, 3, 8);
    return share(0.08, 2.4, 5);
  }
  if (session === "hills") return share(0.05, 1.2, MAX_WORK_KM.hills);
  switch (SESSION_INFO[session].zone) {
    case "threshold": return share(0.1, 3, MAX_WORK_KM.threshold);
    case "interval": return share(0.08, 2.4, 10);
    default: return share(0.05, 1.6, 8);
  }
}

/** Most km at marathon or race pace inside a long run: 20% of the week (Daniels), at least 3. */
export function longWorkCapKm(weekKm: number): number {
  return round1(Math.min(29, Math.max(3, weekKm * 0.2)));
}

/** Interval rep length by how much work the session holds. */
export function repDistanceKm(mainKm: number): number {
  if (mainKm < 3) return 0.4;
  if (mainKm < 5) return 0.8;
  return 1;
}

/**
 * Structured session for a planned run. Recovery and long runs are one steady block.
 * Quality runs follow their session: warm-up, the hard part, cool-down; whatever the caps
 * leave over is added to the cool-down, so the total stays the planned distance.
 */
export function buildWorkout(run: PlannedRun, paces: TrainingPaces): Workout {
  const z = paces.zones;
  if (run.race) {
    return { steps: [{ kind: "work", distanceKm: run.distanceKm, pace: z.race, label: "המרוץ" }], totalKm: run.distanceKm };
  }
  if (run.type === "long") return buildLong(run.longStyle ?? "easy", run.distanceKm, paces, run.maxWorkKm);
  if (run.type !== "quality") {
    return { steps: [{ kind: "steady", distanceKm: run.distanceKm, pace: z.easy }], totalKm: run.distanceKm };
  }
  return buildQuality(run.session ?? "tempo", run.distanceKm, paces, run.maxWorkKm);
}

/**
 * The long run by style: easy all the way; easy with a fast finish (last ~20%, at most 5 km,
 * at marathon pace); a steady middle block (~40% at marathon pace); or race-pace blocks
 * (3 km at race pace with 1 km easy between, up to 12 km of race pace).
 */
export function buildLong(style: LongStyle, distanceKm: number, paces: TrainingPaces, maxWorkKm = Infinity): Workout {
  const z = paces.zones;
  const d = distanceKm;
  const cap = (km: number) => round1(Math.min(km, maxWorkKm));
  const easy = (km: number, label?: string): WorkoutStep => ({ kind: "steady", distanceKm: round1(km), pace: z.long, ...(label ? { label } : {}) });
  const done = (steps: WorkoutStep[]): Workout => ({ steps: steps.filter((s) => s.distanceKm > 0), totalKm: total(steps) });

  if (style === "fast-finish" && d >= 6) {
    const fast = cap(Math.min(5, Math.max(1, d * 0.2)));
    return done([easy(d - fast), { kind: "work", distanceKm: fast, pace: z.marathon, label: "סיום מהיר (קצב מרתון)" }]);
  }
  if (style === "steady" && d >= 8) {
    const first = round1(d * 0.35);
    const block = cap(d * 0.4);
    return done([easy(first), { kind: "work", distanceKm: block, pace: z.marathon, label: "קטע יציב (קצב מרתון)" }, easy(d - first - block, "חזרה לקצב קל")]);
  }
  if (style === "race-blocks" && d >= 10) {
    const warm = round1(Math.min(3, d * 0.2));
    const n = Math.max(1, Math.min(Math.floor(Math.min(MAX_WORK_KM.race, maxWorkKm) / 3), Math.floor((d - warm - 1) * 0.5 / 3)));
    const label = `קצב ${paces.raceKm >= 42 ? "מרתון" : paces.raceKm >= 21 ? "חצי מרתון" : "מרוץ"}`;
    const middle: WorkoutStep[] = [
      { kind: "work", distanceKm: 3, pace: z.race, repeat: n, label },
      { kind: "recover", distanceKm: 1, pace: z.long, repeat: n, label: "קל" },
    ];
    return done([easy(warm, "התחלה קלה"), ...middle, easy(d - warm - total(middle), "סיום קל")]);
  }
  return done([easy(d)]);
}

export function buildQuality(session: QualitySession, distanceKm: number, paces: TrainingPaces, maxWorkKm = Infinity): Workout {
  const z = paces.zones;
  const d = Math.max(2, distanceKm);
  /** The session's own cap, tightened by the plan's cap for this week. */
  const limit = (km: number) => Math.min(km, maxWorkKm);

  if (session === "strides") {
    const n = d < 4 ? 4 : 6;
    const steady = round1(Math.max(1, d - n * 0.2));
    const steps: WorkoutStep[] = [
      { kind: "steady", distanceKm: steady, pace: z.easy },
      { kind: "work", distanceKm: 0.1, pace: z.repetition, repeat: n, label: "האצה" },
      { kind: "recover", distanceKm: 0.1, pace: z.recovery, repeat: n },
    ];
    return { steps, totalKm: total(steps) };
  }

  if (session === "progression") {
    const easy = round1(d * 0.5);
    const fast = round1(Math.min(d * 0.2, limit(Infinity)));
    const mid = round1(Math.min(d * 0.3, d - easy - fast));
    const rest = round1(d - easy - mid - fast);
    const steps: WorkoutStep[] = [
      { kind: "steady", distanceKm: easy, pace: z.easy, label: "התחלה קלה" },
      { kind: "steady", distanceKm: mid, pace: z.marathon, label: "קצב מרתון" },
      { kind: "work", distanceKm: fast, pace: z.threshold, label: "סיום בקצב סף" },
      ...(rest > 0 ? [{ kind: "cooldown" as const, distanceKm: rest, pace: z.easy }] : []),
    ];
    return { steps, totalKm: total(steps) };
  }

  const warmup = round1(Math.min(WARMUP_KM, d * 0.25));
  const baseCooldown = round1(Math.min(COOLDOWN_KM, d * 0.2));
  const main = Math.max(1, d - warmup - baseCooldown);
  const wu: WorkoutStep = { kind: "warmup", distanceKm: warmup, pace: z.easy };
  /** Finish: the planned distance minus what was used, as easy cool-down. */
  const finish = (middle: WorkoutStep[]): Workout => {
    const used = warmup + total(middle);
    const steps = [wu, ...middle, { kind: "cooldown" as const, distanceKm: round1(Math.max(baseCooldown, d - used)), pace: z.easy }];
    return { steps, totalKm: total(steps) };
  };
  /** n × (rep fast + jog), as many as fit in the main part, within the cap. */
  const reps = (rep: number, jog: number, pace: PaceRange, maxWork: number, label?: string, jogPace = z.recovery, jogLabel?: string): WorkoutStep[] => {
    const fit = Math.round(main / (rep + jog));
    const repeat = Math.max(2, Math.min(fit, Math.floor(limit(maxWork) / rep)));
    return [
      { kind: "work", distanceKm: rep, pace, repeat, label },
      { kind: "recover", distanceKm: jog, pace: jogPace, repeat, label: jogLabel },
    ];
  };

  switch (session) {
    case "tempo":
      return finish([{ kind: "work", distanceKm: round1(Math.min(main, limit(MAX_WORK_KM.tempo))), pace: z.threshold, label: "טמפו" }]);
    case "cruise": {
      const rep = main < 4 ? 1 : 1.6;
      return finish(reps(rep, 0.2, z.threshold, MAX_WORK_KM.threshold, "קצב סף"));
    }
    case "vo2-1k":
      return finish(reps(1, 0.4, z.interval, MAX_WORK_KM.interval));
    case "vo2-800":
      return finish(reps(0.8, 0.4, z.interval, MAX_WORK_KM.interval));
    case "speed":
      return finish(reps(0.4, 0.4, z.repetition, MAX_WORK_KM.repetition));
    case "hills":
      return finish(reps(0.2, 0.2, z.interval, MAX_WORK_KM.hills, "בעלייה, מאמץ חזק", z.recovery, "ירידה בג'וג"));
    case "fartlek": {
      const hard = { fastSecPerKm: z.interval.slowSecPerKm, slowSecPerKm: z.threshold.slowSecPerKm };
      return finish(reps(0.4, 0.3, hard, MAX_WORK_KM.interval, "מהיר", z.easy, "רגוע"));
    }
    case "ladder": {
      const room = limit(main);
      const rungs = main >= 5 && room >= 3.6 ? [0.4, 0.8, 1.2, 0.8, 0.4] : main >= 3 && room >= 1.6 ? [0.4, 0.8, 0.4] : [0.4, 0.4];
      const middle: WorkoutStep[] = rungs.flatMap((r, i) => {
        const work: WorkoutStep = { kind: "work", distanceKm: r, pace: z.interval };
        return i < rungs.length - 1 ? [work, { kind: "recover" as const, distanceKm: round1(r / 2), pace: z.recovery }] : [work];
      });
      return finish(middle);
    }
    case "race-pace": {
      const label = `קצב ${paces.raceKm >= 42 ? "מרתון" : paces.raceKm >= 21 ? "חצי מרתון" : `${paces.raceKm} ק"מ`}`;
      if (paces.raceKm >= 21) return finish([{ kind: "work", distanceKm: round1(Math.min(main, limit(MAX_WORK_KM.race))), pace: z.race, label }]);
      return finish(reps(1, 0.4, z.race, MAX_WORK_KM.interval, label));
    }
    default: {
      const unknown: never = session;
      throw new Error(`Unknown session ${String(unknown)}`);
    }
  }
}
