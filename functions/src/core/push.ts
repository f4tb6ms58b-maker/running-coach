import { timingSafeEqual } from "node:crypto";
import type { ImportedRun } from "../../../src/domain/activityFiles";
import { fromGarminActivity, type GarminActivitySummary } from "../../../src/domain/garminActivity";
import { planImport } from "../../../src/domain/runImport";
import type { CompletedRun, PlannedRun } from "../../../src/domain/types";
import type { Deps } from "./connection";

/** Storage for runs pushed by Garmin. */
export interface ActivityRepo {
  plannedRuns(uid: string): Promise<PlannedRun[]>;
  /** Logged runs on these days (to skip runs already logged by hand or from a file). */
  runsOn(uid: string, dates: string[]): Promise<CompletedRun[]>;
  /** Creates the run under this id; false if it exists (Garmin sent it before). */
  createRun(uid: string, id: string, run: Omit<CompletedRun, "id">): Promise<boolean>;
  /** Notes when activities last arrived, without touching the connection status. */
  touchSync(uid: string, at: number): Promise<void>;
  /** Garmin's current permissions for this user, for the app to warn about missing ones. */
  setPermissions(uid: string, permissions: string[]): Promise<void>;
}

export type PushDeps = Deps & { activities: ActivityRepo };

/** More than this in one push is not something Garmin sends; refuse rather than loop. */
export const MAX_ITEMS = 200;

/** The token in the push URL, compared in constant time. */
export function tokenMatches(given: unknown, expected: string): boolean {
  if (typeof given !== "string" || !expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface PushResult {
  added: number;
  duplicates: number;
  skipped: number;
  deregistered: number;
  permissionChanges: number;
}

const list = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null) : [];
const userIdOf = (x: Record<string, unknown>) => (typeof x.userId === "string" || typeof x.userId === "number" ? String(x.userId) : null);

/**
 * One push from Garmin. Its body holds one kind of notification: activities, deregistrations
 * (the user disconnected in Garmin Connect) or permission changes. TO VERIFY: key names against
 * the portal's push spec. Safe to receive twice: a run's id is its Garmin activity id.
 */
export async function handlePush(d: PushDeps, body: unknown): Promise<PushResult> {
  const b = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  const activities = list(b.activities);
  const deregistrations = list(b.deregistrations);
  const permissions = list(b.userPermissionsChange);
  if (activities.length + deregistrations.length + permissions.length > MAX_ITEMS) throw new RangeError("Push too large");
  const result: PushResult = { added: 0, duplicates: 0, skipped: 0, deregistered: 0, permissionChanges: 0 };

  // Activities, gathered per trainee.
  const byTrainee = new Map<string, ImportedRun[]>();
  for (const a of activities) {
    const garminUserId = userIdOf(a);
    const uid = garminUserId && (await d.repo.traineeForGarminUser(garminUserId));
    const run = uid ? fromGarminActivity(a as GarminActivitySummary) : null;
    if (!uid || !run) {
      result.skipped++;
      continue;
    }
    byTrainee.set(uid, [...(byTrainee.get(uid) ?? []), run]);
  }
  for (const [uid, runs] of byTrainee) {
    const dates = [...new Set(runs.map((r) => r.date))];
    const plan = planImport(runs, await d.activities.runsOn(uid, dates), await d.activities.plannedRuns(uid));
    result.duplicates += plan.duplicates;
    for (const run of plan.add) {
      const id = run.source!.replace("garmin:", "garmin-");
      if (await d.activities.createRun(uid, id, run)) result.added++;
      else result.duplicates++;
    }
    await d.activities.touchSync(uid, d.now());
  }

  // Disconnected in Garmin Connect: the grant is gone, so forget the tokens (no call back to Garmin).
  for (const x of deregistrations) {
    const garminUserId = userIdOf(x);
    const uid = garminUserId && (await d.repo.traineeForGarminUser(garminUserId));
    if (!uid) continue;
    await d.repo.deleteConnection(uid);
    await d.repo.setStatus(uid, { status: "disconnected", message: "disconnected_in_garmin" });
    result.deregistered++;
  }

  for (const x of permissions) {
    const garminUserId = userIdOf(x);
    const uid = garminUserId && (await d.repo.traineeForGarminUser(garminUserId));
    if (!uid || !Array.isArray(x.permissions)) continue;
    await d.activities.setPermissions(uid, x.permissions.filter((p): p is string => typeof p === "string").slice(0, 20));
    result.permissionChanges++;
  }
  return result;
}
