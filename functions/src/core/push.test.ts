import { describe, expect, it } from "vitest";
import { handlePush, MAX_ITEMS, tokenMatches } from "./push";
import { connect, setup } from "./testing";

const activity = (over: Record<string, unknown> = {}) => ({
  userId: "g-1",
  activityId: 111,
  activityType: "RUNNING",
  startTimeInSeconds: Date.UTC(2026, 11, 21, 4, 30) / 1000,
  startTimeOffsetInSeconds: 7200,
  durationInSeconds: 2700,
  distanceInMeters: 8000,
  ...over,
});

async function connected() {
  const s = setup();
  await connect(s);
  s.act.planned.set("t1", [{ id: "p1", date: "2026-12-21", type: "recovery", distanceKm: 8 }]);
  return s;
}

describe("tokenMatches", () => {
  it("accepts only the exact token", () => {
    expect(tokenMatches("abc123", "abc123")).toBe(true);
    expect(tokenMatches("abc124", "abc123")).toBe(false);
    expect(tokenMatches("abc", "abc123")).toBe(false);
    expect(tokenMatches(["abc123"], "abc123")).toBe(false);
    expect(tokenMatches("", "")).toBe(false);
  });
});

describe("handlePush: activities", () => {
  it("logs a run, linked to the day's planned workout", async () => {
    const s = await connected();
    const r = await handlePush(s.d, { activities: [activity()] });
    expect(r).toMatchObject({ added: 1, duplicates: 0, skipped: 0 });
    expect(s.act.runs.get("t1")).toEqual([{ id: "garmin-111", date: "2026-12-21", distanceKm: 8, durationSec: 2700, source: "garmin:111", plannedRunId: "p1" }]);
    expect(s.act.synced.get("t1")).toBe(s.d.now());
  });

  it("is safe to receive twice (Garmin retries)", async () => {
    const s = await connected();
    await handlePush(s.d, { activities: [activity()] });
    const again = await handlePush(s.d, { activities: [activity()] });
    expect(again).toMatchObject({ added: 0, duplicates: 1 });
    expect(s.act.runs.get("t1")).toHaveLength(1);
  });

  it("skips a run already logged by hand", async () => {
    const s = await connected();
    s.act.runs.set("t1", [{ id: "hand", date: "2026-12-21", distanceKm: 8.1, durationSec: 2750 }]);
    expect(await handlePush(s.d, { activities: [activity()] })).toMatchObject({ added: 0, duplicates: 1 });
  });

  it("skips unknown Garmin users, other sports and bad data", async () => {
    const s = await connected();
    const r = await handlePush(s.d, { activities: [activity({ userId: "stranger" }), activity({ activityType: "CYCLING" }), activity({ distanceInMeters: "x" }), "junk"] });
    expect(r).toMatchObject({ added: 0, skipped: 3 });
    expect(s.act.runs.size).toBe(0);
  });

  it("links two runs on one day to two different workouts", async () => {
    const s = await connected();
    s.act.planned.set("t1", [
      { id: "p1", date: "2026-12-21", type: "recovery", distanceKm: 8 },
      { id: "p2", date: "2026-12-21", type: "recovery", distanceKm: 3 },
    ]);
    await handlePush(s.d, { activities: [activity(), activity({ activityId: 222, distanceInMeters: 3000, durationInSeconds: 1000, startTimeInSeconds: Date.UTC(2026, 11, 21, 15) / 1000 })] });
    expect(s.act.runs.get("t1")!.map((r) => r.plannedRunId).sort()).toEqual(["p1", "p2"]);
  });

  it("refuses an oversized push", async () => {
    const s = await connected();
    await expect(handlePush(s.d, { activities: Array.from({ length: MAX_ITEMS + 1 }, () => activity()) })).rejects.toBeInstanceOf(RangeError);
  });
});

describe("handlePush: deregistrations and permissions", () => {
  it("forgets the tokens when the user disconnects in Garmin Connect", async () => {
    const s = await connected();
    expect(await handlePush(s.d, { deregistrations: [{ userId: "g-1" }] })).toMatchObject({ deregistered: 1 });
    expect(s.mem.conns.size).toBe(0);
    expect(s.mem.status.get("t1")).toEqual({ status: "disconnected", message: "disconnected_in_garmin" });
    expect(s.log).not.toContain("deregister a1"); // nothing to call back: the grant is gone
  });

  it("records changed permissions", async () => {
    const s = await connected();
    await handlePush(s.d, { userPermissionsChange: [{ userId: "g-1", permissions: ["ACTIVITY_EXPORT", 5] }] });
    expect(s.act.permissions.get("t1")).toEqual(["ACTIVITY_EXPORT"]);
  });

  it("ignores an empty or unknown body", async () => {
    const s = await connected();
    expect(await handlePush(s.d, null)).toEqual({ added: 0, duplicates: 0, skipped: 0, deregistered: 0, permissionChanges: 0 });
    expect(await handlePush(s.d, { somethingElse: [1] })).toMatchObject({ added: 0 });
  });
});
