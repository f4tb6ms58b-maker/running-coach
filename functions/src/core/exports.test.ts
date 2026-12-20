import { describe, expect, it } from "vitest";
import { garminWorkoutHash, toGarminWorkout } from "../../../src/domain/garminWorkout";
import { recommendedPaces } from "../../../src/domain/trainingPaces";
import type { PlannedRun } from "../../../src/domain/types";
import { buildWorkout } from "../../../src/domain/workouts";
import { NotAllowed } from "./connection";
import { BadRequest, BUSY_MS, exportWorkout, HOURLY_QUOTA, removeExport, TooMany } from "./exports";
import { GarminHttpError } from "./garminClient";
import { connect, setup } from "./testing";

const paces = recommendedPaces({ id: "a", name: "x", experience: "intermediate", currentWeeklyKm: 25, best5kMin: 25 });
const plan = (over: Partial<PlannedRun> = {}): PlannedRun => ({ id: "run-1", date: "2026-12-22", type: "quality", session: "tempo", distanceKm: 8, ...over });
const input = (r: PlannedRun = plan()) => ({ traineeUid: "t1", runId: r.id, date: r.date, workout: toGarminWorkout(r, buildWorkout(r, paces), "Tempo") });

async function connected(overrides?: Parameters<typeof setup>[0]) {
  const s = setup(overrides);
  await connect(s);
  s.log.length = 0;
  return s;
}

describe("exportWorkout", () => {
  it("creates the workout, schedules it, and records it as synced", async () => {
    const s = await connected();
    const e = await exportWorkout(s.d, "t1", input());
    expect(e).toMatchObject({ status: "synced", garminWorkoutId: "w1", scheduleId: "s-w1-2026-12-22" });
    expect(e.hash).toBe(garminWorkoutHash(input().workout, "2026-12-22"));
    expect(s.log).toEqual(["create Tempo with a1", "schedule w1 2026-12-22"]);
    expect(s.ex.docs.get("t1/run-1")).toEqual(e);
  });

  it("lets the coach send, nobody else", async () => {
    const s = await connected();
    expect((await exportWorkout(s.d, "c1", input())).status).toBe("synced");
    await expect(exportWorkout(s.d, "t2", input())).rejects.toBeInstanceOf(NotAllowed);
  });

  it("does nothing when the same workout is sent again", async () => {
    const s = await connected();
    await exportWorkout(s.d, "t1", input());
    s.log.length = 0;
    expect((await exportWorkout(s.d, "t1", input())).status).toBe("synced");
    expect(s.log).toEqual([]);
  });

  it("replaces an edited workout and moves it to its new day", async () => {
    const s = await connected();
    await exportWorkout(s.d, "t1", input());
    s.log.length = 0;
    const e = await exportWorkout(s.d, "t1", input(plan({ date: "2026-12-23", distanceKm: 9 })));
    expect(s.log).toEqual(["put w1 Tempo with a1", "unschedule s-w1-2026-12-22", "schedule w1 2026-12-23"]);
    expect(e).toMatchObject({ status: "synced", garminWorkoutId: "w1", scheduleId: "s-w1-2026-12-23" });
  });

  it("creates it again when it was deleted in Garmin Connect", async () => {
    const s = await connected();
    await exportWorkout(s.d, "t1", input());
    const put = s.d.garmin.putWorkout;
    s.d.garmin.putWorkout = async (t, w, id) => (id ? Promise.reject(new GarminHttpError(404, "gone")) : put(t, w));
    const e = await exportWorkout(s.d, "t1", input(plan({ distanceKm: 10 })));
    expect(e).toMatchObject({ status: "synced", garminWorkoutId: "w2" });
  });

  it("sends once on a double tap", async () => {
    const s = await connected();
    await s.d.exports.beginExport("t1", "run-1", "x", s.d.now(), BUSY_MS); // a send in flight
    expect((await exportWorkout(s.d, "t1", input())).status).toBe("pending");
    expect(s.log).toEqual([]);
    s.tick(BUSY_MS + 1); // that send was lost: retry is allowed
    expect((await exportWorkout(s.d, "t1", input())).status).toBe("synced");
  });

  it("records a failure with a short reason, and keeps the Garmin id", async () => {
    const s = await connected();
    await exportWorkout(s.d, "t1", input());
    s.d.garmin.putWorkout = async () => Promise.reject(new GarminHttpError(403, "no WORKOUT_IMPORT"));
    const e = await exportWorkout(s.d, "t1", input(plan({ distanceKm: 9 })));
    expect(e).toMatchObject({ status: "failed", error: "no_permission", garminWorkoutId: "w1" });
  });

  it("says when the trainee is not connected", async () => {
    const s = setup();
    expect(await exportWorkout(s.d, "t1", input())).toMatchObject({ status: "failed", error: "not_connected" });
  });

  it("refuses bad input before calling Garmin", async () => {
    const s = await connected();
    await expect(exportWorkout(s.d, "t1", { ...input(), date: "22/12/2026" })).rejects.toBeInstanceOf(BadRequest);
    await expect(exportWorkout(s.d, "t1", { ...input(), runId: "other" })).rejects.toThrow(/another run/);
    await expect(exportWorkout(s.d, "t1", { ...input(), workout: { workoutName: "x" } })).rejects.toBeInstanceOf(BadRequest);
    expect(s.log).toEqual([]);
  });

  it("stops at the hourly budget", async () => {
    const s = await connected();
    for (let i = 0; i < HOURLY_QUOTA; i++) await exportWorkout(s.d, "t1", input());
    await expect(exportWorkout(s.d, "t1", input())).rejects.toBeInstanceOf(TooMany);
  });
});

describe("removeExport", () => {
  it("takes the workout off the calendar and the library", async () => {
    const s = await connected();
    await exportWorkout(s.d, "t1", input());
    s.log.length = 0;
    await removeExport(s.d, "t1", "t1", "run-1");
    expect(s.log).toEqual(["unschedule s-w1-2026-12-22", "delete w1"]);
    expect(s.ex.docs.size).toBe(0);
  });

  it("forgets the export even when Garmin fails", async () => {
    const s = await connected({ deleteWorkout: async () => Promise.reject(new GarminHttpError(500, "x")) });
    await exportWorkout(s.d, "t1", input());
    await removeExport(s.d, "t1", "t1", "run-1");
    expect(s.ex.docs.size).toBe(0);
  });
});
