import { describe, expect, it } from "vitest";
import { garminWorkoutHash, toGarminWorkout } from "../../domain/garminWorkout";
import { recommendedPaces } from "../../domain/trainingPaces";
import type { PlannedRun, TrainingPlan } from "../../domain/types";
import { buildWorkout } from "../../domain/workouts";
import { MOCK_FAIL_KEY, mockGarmin } from "./mockProvider";
import type { ExportState, GarminConnection } from "./types";

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

const paces = recommendedPaces({ id: "a", name: "x", experience: "intermediate", currentWeeklyKm: 25, best5kMin: 25 });
const run: PlannedRun = { id: "p1", date: "2026-12-22", type: "quality", session: "tempo", distanceKm: 8 };
const request = (r = run) => {
  const workout = toGarminWorkout(r, buildWorkout(r, paces), "Tempo");
  return { runId: r.id, date: r.date, workout, hash: garminWorkoutHash(workout, r.date) };
};
const NOW = Date.UTC(2026, 11, 15, 8);

function setup() {
  const storage = memoryStorage();
  const g = mockGarmin("ath", { storage, delayMs: 0, now: () => NOW });
  const conn: GarminConnection[] = [];
  const exports: Map<string, ExportState>[] = [];
  g.watchConnection((c) => conn.push(c));
  g.watchExports((s) => exports.push(s));
  return { g, storage, conn, exports, last: () => exports[exports.length - 1] };
}

describe("mockGarmin", () => {
  it("connects and disconnects, telling its listeners", async () => {
    const { g, conn } = setup();
    expect(conn.at(-1)?.status).toBe("disconnected");
    await g.connect();
    expect(conn.at(-1)).toMatchObject({ status: "connected", permissions: ["ACTIVITY_EXPORT", "WORKOUT_IMPORT"] });
    await g.disconnect();
    expect(conn.at(-1)?.status).toBe("disconnected");
  });

  it("refuses to send before connecting", async () => {
    await expect(setup().g.exportWorkout(request())).rejects.toThrow(/not connected/);
  });

  it("sends through pending to synced, keeps the id on a re-send, skips an unchanged one", async () => {
    const { g, exports, last } = setup();
    await g.connect();
    await g.exportWorkout(request());
    expect(exports.some((s) => s.get("p1")?.status === "pending")).toBe(true);
    expect(last().get("p1")).toMatchObject({ status: "synced", garminWorkoutId: "mock-1" });
    const count = exports.length;
    await g.exportWorkout(request());
    expect(exports.length).toBe(count);
    await g.exportWorkout(request({ ...run, distanceKm: 9 }));
    expect(last().get("p1")).toMatchObject({ status: "synced", garminWorkoutId: "mock-1" });
    await g.removeWorkout("p1");
    expect(last().has("p1")).toBe(false);
  });

  it("can be made to fail, to show the error states", async () => {
    const { g, storage, last } = setup();
    await g.connect();
    storage.setItem(MOCK_FAIL_KEY, "1");
    await g.exportWorkout(request());
    expect(last().get("p1")).toMatchObject({ status: "failed", error: "garmin_error" });
    await expect(g.syncNow!({ plan: { athleteId: "ath", settings: {} as TrainingPlan["settings"], runs: [] }, completed: [], today: "2026-12-20" })).rejects.toThrow();
  });

  it("finds the planned runs of the last days since connecting, the same on every sync", async () => {
    const { g, conn } = setup();
    await g.connect();
    const plan: TrainingPlan = {
      athleteId: "ath",
      settings: {} as TrainingPlan["settings"],
      runs: [
        { id: "old", date: "2026-12-10", type: "recovery", distanceKm: 6 },
        { id: "a", date: "2026-12-16", type: "recovery", distanceKm: 6 },
        { id: "b", date: "2026-12-18", type: "quality", session: "tempo", distanceKm: 8 },
        { id: "future", date: "2026-12-20", type: "long", distanceKm: 14 },
      ],
    };
    const first = await g.syncNow!({ plan, completed: [], today: "2026-12-20" });
    expect(first.map((r) => r.source)).toEqual(["garmin:mock-a", "garmin:mock-b"]);
    expect(first[0].distanceKm).toBeGreaterThan(5.8);
    expect(first[0].distanceKm).toBeLessThan(6.4);
    expect(await g.syncNow!({ plan, completed: [], today: "2026-12-20" })).toEqual(first);
    expect(conn.at(-1)?.lastSyncAt).toBe(NOW);
  });
});
