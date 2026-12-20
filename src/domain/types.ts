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

export type Experience = "beginner" | "intermediate" | "advanced";

export interface Athlete {
  id: string;
  name: string;
  age?: number;
  weightKg?: number;
  heightCm?: number;
  experience: Experience;
  currentWeeklyKm: number;
  best5kMin?: number;
  notes?: string;
}

export interface PlanSettings {
  goalDistanceKm: number;
  goalTimeMin?: number;
  weeks: number;
  /** ISO date, YYYY-MM-DD */
  startDate: string;
  /** One entry per run in the week; the length is the number of runs per week. */
  weeklyTypes: RunType[];
}

export interface PlannedRun {
  id: string;
  /** ISO date, YYYY-MM-DD */
  date: string;
  type: RunType;
  /** Which quality session (quality runs only). */
  session?: QualitySession;
  distanceKm: number;
  /** Optional time of day, "HH:MM" (24h). */
  time?: string;
  /** Optional free-text note for this workout. */
  note?: string;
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
}
