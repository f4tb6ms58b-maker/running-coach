import type { ImportedRun } from "./activityFiles";
import type { RunMetrics } from "./types";

/**
 * An activity summary as Garmin's Activity API pushes it.
 *
 * TO VERIFY against the Activity API spec in the Garmin Developer Portal once access is granted:
 * the field names below follow Garmin's published activity summary; anything missing or of the
 * wrong type is ignored rather than trusted.
 */
export interface GarminActivitySummary {
  userId?: unknown;
  summaryId?: unknown;
  activityId?: unknown;
  activityType?: unknown;
  /** Seconds since the epoch (UTC), and the offset of the place where it was run. */
  startTimeInSeconds?: unknown;
  startTimeOffsetInSeconds?: unknown;
  durationInSeconds?: unknown;
  distanceInMeters?: unknown;
  averageHeartRateInBeatsPerMinute?: unknown;
  maxHeartRateInBeatsPerMinute?: unknown;
  totalElevationGainInMeters?: unknown;
  activeKilocalories?: unknown;
}

/** Garmin's running types (road, trail, treadmill, track, virtual, ultra...). */
const isRun = (type: unknown) => typeof type === "string" && /(^|_)RUN(NING)?($|_)/.test(type.toUpperCase());
const num = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : undefined;
const id = (v: unknown): string | undefined =>
  (typeof v === "string" && /^[\w-]{1,60}$/.test(v)) || (typeof v === "number" && Number.isSafeInteger(v) && v > 0) ? String(v) : undefined;

/** Shorter or slower than this is not a run worth logging (a mis-tap on the watch). */
const MIN_KM = 0.2;
const MIN_SEC = 60;

/**
 * A pushed activity as a run to log, or null when it is not a run or cannot be trusted.
 * The date is where it was run, not UTC: a 06:00 run in Israel stays on its own day.
 */
export function fromGarminActivity(a: GarminActivitySummary): ImportedRun | null {
  const activityId = id(a.activityId) ?? id(a.summaryId);
  if (!activityId || !isRun(a.activityType)) return null;
  const start = num(a.startTimeInSeconds, 946684800, 4102444800); // 2000..2100
  const offset = num(a.startTimeOffsetInSeconds, -14 * 3600, 14 * 3600) ?? 0;
  const meters = num(a.distanceInMeters, 0, 400_000);
  const sec = num(a.durationInSeconds, 0, 360_000);
  if (start === undefined || meters === undefined || sec === undefined || meters / 1000 < MIN_KM || sec < MIN_SEC) return null;

  const metrics: RunMetrics = {};
  const avgHr = num(a.averageHeartRateInBeatsPerMinute, 1, 259);
  const maxHr = num(a.maxHeartRateInBeatsPerMinute, 1, 259);
  const climb = num(a.totalElevationGainInMeters, 0, 20_000);
  const kcal = num(a.activeKilocalories, 0, 20_000);
  if (avgHr !== undefined) metrics.avgHr = Math.round(avgHr);
  if (maxHr !== undefined) metrics.maxHr = Math.round(maxHr);
  if (climb !== undefined) metrics.elevationGainM = Math.round(climb);
  if (kcal !== undefined) metrics.calories = Math.round(kcal);

  return {
    date: new Date((start + offset) * 1000).toISOString().slice(0, 10),
    distanceKm: Math.round(meters / 10) / 100,
    durationSec: Math.round(sec),
    source: `garmin:${activityId}`,
    ...(Object.keys(metrics).length ? { metrics } : {}),
  };
}
