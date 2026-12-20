import type { ImportedRun } from "../../domain/activityFiles";
import type { GarminWorkout } from "../../domain/garminWorkout";
import type { CompletedRun, TrainingPlan } from "../../domain/types";

/**
 * Garmin, behind one interface so the rest of the app never talks to Garmin directly.
 * "live" goes through the server (Cloud Functions), "mock" simulates it in this browser,
 * and with no provider at all the app offers watch files (FIT export, FIT/TCX/GPX import).
 */
export type GarminMode = "off" | "mock" | "live";

export type ConnectionStatus = "disconnected" | "connected" | "token_expired" | "error";

export interface GarminConnection {
  status: ConnectionStatus;
  /** Last time activities arrived from Garmin (ms since epoch). */
  lastSyncAt?: number;
  /** Short reason for "error", "token_expired" or a disconnect made in Garmin Connect. */
  message?: string;
  /** What the athlete allowed at Garmin (ACTIVITY_EXPORT, WORKOUT_IMPORT...). */
  permissions?: string[];
}

/** Where one planned workout stands on Garmin. "Outdated" is not stored: it is a hash mismatch. */
export interface ExportState {
  status: "pending" | "synced" | "failed";
  /** Hash of the workout as it was sent; a different hash now means it was edited since. */
  hash: string;
  garminWorkoutId?: string;
  /** ms since epoch. */
  at: number;
  error?: string;
}

export interface ExportRequest {
  runId: string;
  /** YYYY-MM-DD: the day it goes on in the Garmin calendar. */
  date: string;
  workout: GarminWorkout;
  hash: string;
}

/** What the mock needs to invent activities; the live provider ignores it (Garmin pushes). */
export interface SyncContext {
  plan: TrainingPlan;
  completed: CompletedRun[];
  today: string;
}

/** Garmin for one athlete. */
export interface GarminProvider {
  readonly mode: Exclude<GarminMode, "off">;
  watchConnection(listener: (c: GarminConnection) => void): () => void;
  /** Live: leaves the page for Garmin's consent screen and comes back connected. */
  connect(): Promise<void>;
  /** Revokes access at Garmin and forgets the tokens; imported runs stay. */
  disconnect(): Promise<void>;
  /** Export states by planned run id. */
  watchExports(listener: (states: Map<string, ExportState>) => void): () => void;
  /** Creates the workout on Garmin, or replaces the one sent before, and puts it on its date. */
  exportWorkout(request: ExportRequest): Promise<void>;
  /** The planned run was deleted: take its workout off Garmin. */
  removeWorkout(runId: string): Promise<void>;
  /**
   * Activities to log now. Live: Garmin pushes them to the server, which logs them itself, so
   * this only refreshes the status and returns nothing. Mock: invents them from the plan.
   */
  syncNow(context: SyncContext): Promise<ImportedRun[]>;
}
