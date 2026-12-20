import { describe, expect, it } from "vitest";
import { fromGarminActivity } from "./garminActivity";
import { planImport } from "./runImport";
import type { PlannedRun } from "./types";

// 2026-12-21 04:30 UTC = 06:30 in Israel (UTC+2).
const base = {
  userId: "g-1",
  summaryId: "s-9",
  activityId: 123456789,
  activityType: "RUNNING",
  startTimeInSeconds: Date.UTC(2026, 11, 21, 4, 30) / 1000,
  startTimeOffsetInSeconds: 7200,
  durationInSeconds: 2735.4,
  distanceInMeters: 8012.6,
  averageHeartRateInBeatsPerMinute: 151,
  maxHeartRateInBeatsPerMinute: 176,
  totalElevationGainInMeters: 42.4,
  activeKilocalories: 560,
};

describe("fromGarminActivity", () => {
  it("maps a run summary to a run to log", () => {
    expect(fromGarminActivity(base)).toEqual({
      date: "2026-12-21",
      distanceKm: 8.01,
      durationSec: 2735,
      source: "garmin:123456789",
      metrics: { avgHr: 151, maxHr: 176, elevationGainM: 42, calories: 560 },
    });
  });

  it("dates the run where it was run", () => {
    // 23:30 UTC on the 20th is already the 21st in Israel.
    const late = { ...base, startTimeInSeconds: Date.UTC(2026, 11, 20, 23, 30) / 1000 };
    expect(fromGarminActivity(late)?.date).toBe("2026-12-21");
    expect(fromGarminActivity({ ...late, startTimeOffsetInSeconds: undefined })?.date).toBe("2026-12-20");
  });

  it("takes every kind of run, and nothing else", () => {
    for (const t of ["TRAIL_RUNNING", "TREADMILL_RUNNING", "TRACK_RUNNING", "VIRTUAL_RUN", "ULTRA_RUN", "street_running"]) {
      expect(fromGarminActivity({ ...base, activityType: t })).not.toBeNull();
    }
    for (const t of ["CYCLING", "WALKING", "LAP_SWIMMING", "RUNWAY", undefined]) expect(fromGarminActivity({ ...base, activityType: t })).toBeNull();
  });

  it("skips mis-taps and untrustworthy values", () => {
    expect(fromGarminActivity({ ...base, distanceInMeters: 50 })).toBeNull();
    expect(fromGarminActivity({ ...base, durationInSeconds: 20 })).toBeNull();
    expect(fromGarminActivity({ ...base, distanceInMeters: "8000" })).toBeNull();
    expect(fromGarminActivity({ ...base, activityId: "../x", summaryId: undefined })).toBeNull();
    const odd = fromGarminActivity({ ...base, averageHeartRateInBeatsPerMinute: 400, activeKilocalories: -3, maxHeartRateInBeatsPerMinute: undefined, totalElevationGainInMeters: undefined });
    expect(odd?.metrics).toBeUndefined();
  });

  it("links to the planned workout of that day, and is skipped when already logged", () => {
    const run = fromGarminActivity(base)!;
    const planned: PlannedRun[] = [{ id: "p1", date: "2026-12-21", type: "recovery", distanceKm: 8 }];
    expect(planImport([run], [], planned).add[0]).toMatchObject({ plannedRunId: "p1", source: "garmin:123456789" });
    const handLogged = { id: "c1", date: "2026-12-21", distanceKm: 8, durationSec: 2700 };
    expect(planImport([run], [handLogged], planned)).toEqual({ add: [], duplicates: 1 });
  });
});
