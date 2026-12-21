/** Recovery: easy aerobic running. Quality: a hard session (see QualitySession). Long: the long run. */
export type RunType = "recovery" | "quality" | "long";

/** The kinds of quality session the plan rotates through. */
export type QualitySession =
  | "strides"
  | "fartlek"
  | "hills"
  | "progression"
  | "tempo"
  | "cruise"
  | "vo2-1k"
  | "vo2-800"
  | "ladder"
  | "speed"
  | "race-pace";

/** Variations of the long run, so it is not the same steady run every week. */
export type LongStyle = "easy" | "fast-finish" | "steady" | "race-blocks";

export type Experience = "beginner" | "intermediate" | "advanced";

export interface Athlete {
  id: string;
  name: string;
  age?: number;
  weightKg?: number;
  heightCm?: number;
  experience: Experience;
  /** Weekly km before the plan; the plan's weekly range replaces it when a plan is built. */
  currentWeeklyKm: number;
  /** Older profiles: a 5 km time in minutes. New ones use baseRun. */
  best5kMin?: number;
  /** A recent run or race at full effort, any distance: the starting point for fitness and paces. */
  baseRun?: { distanceKm: number; timeSec: number };
  notes?: string;
}

export interface PlanSettings {
  goalDistanceKm: number;
  /** Target time in minutes (may be fractional: 52.5 = 52:30). */
  goalTimeMin?: number;
  weeks: number;
  /** Weekly km range for this plan (at most 5 km apart): it starts at the bottom and builds to the top. */
  weeklyKmMin?: number;
  weeklyKmMax?: number;
  /** A specific race: the plan ends on its date. */
  raceName?: string;
  /** ISO date of the race. */
  raceDate?: string;
  /** ISO date, YYYY-MM-DD */
  startDate: string;
  /** One entry per run in the week; the length is the number of runs per week. */
  weeklyTypes: RunType[];
  /** Which version of the plan-building rules made this plan (see PLAN_RULES_VERSION); none means the first. */
  rulesVersion?: number;
}

export interface PlannedRun {
  id: string;
  /** ISO date, YYYY-MM-DD */
  date: string;
  type: RunType;
  /** Which quality session (quality runs only). */
  session?: QualitySession;
  /** How the long run is run (long runs only; none means easy). */
  longStyle?: LongStyle;
  /** Race day: the run is the race itself. */
  race?: boolean;
  distanceKm: number;
  /** Optional time of day, "HH:MM" (24h). */
  time?: string;
  /** Optional free-text note for this workout. */
  note?: string;
  /** Most km of hard running in this session, set by the plan from that week's volume; older plans have none. */
  maxWorkKm?: number;
}

export interface TrainingPlan {
  athleteId: string;
  settings: PlanSettings;
  runs: PlannedRun[];
}

export type Feel = 1 | 2 | 3 | 4 | 5;

export interface CompletedRun {
  id: string;
  plannedRunId?: string;
  /** ISO date, YYYY-MM-DD */
  date: string;
  distanceKm: number;
  durationSec: number;
  feel?: Feel;
  notes?: string;
  /** Where an imported run came from (e.g. "fit:1103828340", "icu:i123"), to skip duplicates. */
  source?: string;
  /** Fastest continuous stretch inside the run (from a watch file), when it says more about fitness than the whole run. */
  best?: { distanceKm: number; durationSec: number };
  /** What the watch measured beyond distance and time (imported runs only; any part may be missing). */
  metrics?: RunMetrics;
  /**
   * Marked as done without a distance or time. distanceKm and durationSec then hold the plan's
   * figures, so weekly volume and load stay sensible, but no pace or fitness is read from it.
   */
  unmeasured?: true;
}

/** Sensor data from a watch. Every field is optional: no heart-rate strap, no GPS, no barometer. */
export interface RunMetrics {
  avgHr?: number;
  maxHr?: number;
  /** Total climb, metres. */
  elevationGainM?: number;
  calories?: number;
  /** Laps or splits as the watch recorded them. */
  laps?: { distanceKm: number; durationSec: number }[];
}
