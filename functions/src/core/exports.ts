import { garminWorkoutHash, garminWorkoutProblems, type GarminWorkout } from "../../../src/domain/garminWorkout";
import { accessTokenFor, mayActFor, NotAllowed, type Deps } from "./connection";
import { GarminHttpError } from "./garminClient";

/** As stored in trainees/{uid}/garmin/export_{runId}; the app reads it (see ExportState). */
export interface StoredExport {
  status: "pending" | "synced" | "failed";
  hash: string;
  at: number;
  garminWorkoutId?: string;
  /** Garmin's id for the workout's place in the calendar, to move it later. */
  scheduleId?: string;
  error?: string;
}

/** Storage for exports, next to the connection Repo. */
export interface ExportRepo {
  getExport(uid: string, runId: string): Promise<StoredExport | null>;
  /**
   * Marks the export pending, unless another send of it started less than `busyMs` ago.
   * Returns the state before (null if none), or "busy". Atomic: a double tap sends once.
   */
  beginExport(uid: string, runId: string, hash: string, now: number, busyMs: number): Promise<StoredExport | null | "busy">;
  setExport(uid: string, runId: string, e: StoredExport): Promise<void>;
  deleteExport(uid: string, runId: string): Promise<void>;
  /** Counts a request against the trainee's hourly budget; false when it is spent. */
  takeQuota(uid: string, now: number): Promise<boolean>;
}

export type ExportDeps = Deps & { exports: ExportRepo };

/** A send that has not finished in this long is taken as lost and may be retried. */
export const BUSY_MS = 60_000;
/** Garmin requests per trainee per hour (sends and removals), well under Garmin's limits. */
export const HOURLY_QUOTA = 60;

export class BadRequest extends Error {}
export class TooMany extends Error {}

export interface ExportInput {
  traineeUid: string;
  runId: string;
  date: string;
  workout: unknown;
}

/** Short reasons the app turns into Hebrew; Garmin's own text stays in the server log. */
export type ExportError = "not_connected" | "no_permission" | "reconnect" | "garmin_error";

function reason(e: unknown): ExportError {
  if (e instanceof NotAllowed) return "not_connected";
  if (e instanceof GarminHttpError) {
    if (e.unauthorized) return "reconnect";
    if (e.status === 403) return "no_permission";
  }
  return "garmin_error";
}

async function guard(d: ExportDeps, caller: string, traineeUid: string) {
  if (!(await mayActFor(d, caller, traineeUid))) throw new NotAllowed("Not your trainee");
  if (!(await d.exports.takeQuota(traineeUid, d.now()))) throw new TooMany("Too many Garmin requests this hour");
}

/**
 * Puts a planned workout on the trainee's Garmin calendar. Sending the same workout again is
 * a no-op; sending an edited one replaces what was sent (same Garmin workout, moved if the
 * day changed). The outcome is written to the export doc, which the app watches.
 */
export async function exportWorkout(d: ExportDeps, caller: string, input: ExportInput): Promise<StoredExport> {
  const { traineeUid, runId, date } = input;
  if (typeof runId !== "string" || !/^[\w-]{1,80}$/.test(runId)) throw new BadRequest("run id");
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw new BadRequest("date");
  const problems = garminWorkoutProblems(input.workout);
  if (problems.length) throw new BadRequest(`workout: ${problems.slice(0, 3).join(", ")}`);
  const workout = input.workout as GarminWorkout;
  if (workout.workoutSourceId !== runId) throw new BadRequest("workout is for another run");
  await guard(d, caller, traineeUid);

  const hash = garminWorkoutHash(workout, date);
  const before = await d.exports.beginExport(traineeUid, runId, hash, d.now(), BUSY_MS);
  if (before === "busy") return { status: "pending", hash, at: d.now() };
  if (before?.status === "synced" && before.hash === hash) {
    await d.exports.setExport(traineeUid, runId, before); // nothing changed: restore and stop
    return before;
  }
  let garminWorkoutId = before?.garminWorkoutId;
  try {
    const token = await accessTokenFor(d, traineeUid);
    try {
      garminWorkoutId = await d.garmin.putWorkout(token, workout, garminWorkoutId);
    } catch (e) {
      // Deleted in Garmin Connect since: create it again.
      if (!(e instanceof GarminHttpError && e.status === 404 && garminWorkoutId)) throw e;
      garminWorkoutId = await d.garmin.putWorkout(token, workout);
    }
    if (before?.scheduleId) await d.garmin.unschedule(token, before.scheduleId).catch(() => {});
    const scheduleId = await d.garmin.schedule(token, garminWorkoutId, date);
    const done: StoredExport = { status: "synced", hash, at: d.now(), garminWorkoutId, ...(scheduleId ? { scheduleId } : {}) };
    await d.exports.setExport(traineeUid, runId, done);
    return done;
  } catch (e) {
    console.error("garmin export failed", e instanceof GarminHttpError ? `${e.status} ${e.detail}` : e);
    const failed: StoredExport = { status: "failed", hash, at: d.now(), error: reason(e), ...(garminWorkoutId ? { garminWorkoutId } : {}) };
    await d.exports.setExport(traineeUid, runId, failed);
    return failed;
  }
}

/**
 * The planned run was deleted: take its workout off Garmin too. Best effort; the export doc
 * goes either way, so the app stops showing it.
 */
export async function removeExport(d: ExportDeps, caller: string, traineeUid: string, runId: string): Promise<void> {
  if (typeof runId !== "string" || !/^[\w-]{1,80}$/.test(runId)) throw new BadRequest("run id");
  await guard(d, caller, traineeUid);
  const e = await d.exports.getExport(traineeUid, runId);
  if (!e) return;
  if (e.garminWorkoutId) {
    try {
      const token = await accessTokenFor(d, traineeUid);
      if (e.scheduleId) await d.garmin.unschedule(token, e.scheduleId).catch(() => {});
      await d.garmin.deleteWorkout(token, e.garminWorkoutId);
    } catch (err) {
      console.warn("garmin workout removal failed", err instanceof GarminHttpError ? err.status : err);
    }
  }
  await d.exports.deleteExport(traineeUid, runId);
}
