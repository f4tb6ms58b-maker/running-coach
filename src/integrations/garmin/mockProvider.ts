import type { ImportedRun } from "../../domain/activityFiles";
import { addDays } from "../../domain/dates";
import { garminWorkoutProblems } from "../../domain/garminWorkout";
import type { ExportState, GarminConnection, GarminProvider } from "./types";

/**
 * Garmin simulated in this browser, for building and trying the flow before Garmin grants
 * access (VITE_GARMIN_MODE=mock). Same interface as the live provider; state in localStorage.
 * Nothing leaves the device.
 */
export interface MockOptions {
  storage: Pick<Storage, "getItem" | "setItem">;
  /** How long Garmin "takes" to answer. */
  delayMs?: number;
  now?: () => number;
}

interface MockState {
  connection: GarminConnection;
  connectedAt?: number;
  exports: Record<string, ExportState>;
  nextWorkoutId: number;
}

const key = (athleteId: string) => `runcoach.garminMock.${athleteId}`;
/** When set, every Garmin call fails: to see the error states. */
export const MOCK_FAIL_KEY = "runcoach.garminMock.fail";
/** Days back the mock "finds" runs for, like a watch that synced after a few days away. */
const SYNC_DAYS = 7;

/** A small stable number from a string, so invented runs are the same on every sync. */
function seed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

export function mockGarmin(athleteId: string, opts: MockOptions): GarminProvider {
  const { storage, delayMs = 700, now = Date.now } = opts;
  const connectionListeners = new Set<(c: GarminConnection) => void>();
  const exportListeners = new Set<(s: Map<string, ExportState>) => void>();

  const read = (): MockState => {
    try {
      const raw = storage.getItem(key(athleteId));
      if (raw) return JSON.parse(raw) as MockState;
    } catch {
      // unreadable: start over
    }
    return { connection: { status: "disconnected" }, exports: {}, nextWorkoutId: 1 };
  };
  const write = (next: MockState) => {
    storage.setItem(key(athleteId), JSON.stringify(next));
    connectionListeners.forEach((l) => l(next.connection));
    exportListeners.forEach((l) => l(new Map(Object.entries(next.exports))));
  };
  const update = (change: (s: MockState) => void) => {
    const s = read();
    change(s);
    write(s);
  };
  const wait = () => new Promise((r) => setTimeout(r, delayMs));
  const failing = () => storage.getItem(MOCK_FAIL_KEY) === "1";
  const requireConnected = () => {
    if (read().connection.status !== "connected") throw new Error("Garmin is not connected");
  };

  return {
    mode: "mock",
    watchConnection(listener) {
      connectionListeners.add(listener);
      listener(read().connection);
      return () => void connectionListeners.delete(listener);
    },
    watchExports(listener) {
      exportListeners.add(listener);
      listener(new Map(Object.entries(read().exports)));
      return () => void exportListeners.delete(listener);
    },
    async connect() {
      await wait();
      if (failing()) throw new Error("Garmin did not answer (simulated)");
      update((s) => {
        s.connection = { status: "connected", permissions: ["ACTIVITY_EXPORT", "WORKOUT_IMPORT"] };
        s.connectedAt = now();
      });
    },
    async disconnect() {
      await wait();
      update((s) => {
        s.connection = { status: "disconnected" };
        delete s.connectedAt;
      });
    },
    async exportWorkout({ runId, workout, hash }) {
      requireConnected();
      const problems = garminWorkoutProblems(workout);
      if (problems.length) throw new Error(`Invalid workout: ${problems[0]}`);
      const before = read().exports[runId];
      if (before?.status === "synced" && before.hash === hash) return;
      update((s) => void (s.exports[runId] = { ...before, status: "pending", hash, at: now() }));
      await wait();
      update((s) => {
        if (failing()) {
          s.exports[runId] = { ...before, status: "failed", hash, at: now(), error: "garmin_error" };
          return;
        }
        const garminWorkoutId = before?.garminWorkoutId ?? `mock-${s.nextWorkoutId++}`;
        s.exports[runId] = { status: "synced", hash, at: now(), garminWorkoutId };
      });
    },
    async removeWorkout(runId) {
      if (!read().exports[runId]) return;
      await wait();
      update((s) => void delete s.exports[runId]);
    },
    /**
     * Invents what the watch would have recorded: the planned runs of the last days, since
     * connecting, a little off plan. The app's usual import then skips what is already logged.
     */
    async syncNow({ plan, today }) {
      requireConnected();
      await wait();
      if (failing()) throw new Error("Garmin did not answer (simulated)");
      const state = read();
      const since = new Date(state.connectedAt ?? now()).toISOString().slice(0, 10);
      const from = addDays(today, -SYNC_DAYS) > since ? addDays(today, -SYNC_DAYS) : since;
      const runs: ImportedRun[] = plan.runs
        .filter((r) => r.date >= from && r.date < today)
        .map((r) => {
          const x = seed(r.id);
          const distanceKm = Math.round(r.distanceKm * (0.97 + x * 0.06) * 100) / 100;
          const secPerKm = r.type === "quality" ? 300 + x * 30 : 345 + x * 40;
          return {
            date: r.date,
            distanceKm,
            durationSec: Math.round(distanceKm * secPerKm),
            source: `garmin:mock-${r.id}`,
            metrics: { avgHr: Math.round(138 + x * 25 + (r.type === "quality" ? 12 : 0)), maxHr: Math.round(165 + x * 18), elevationGainM: Math.round(x * 80), calories: Math.round(distanceKm * 68) },
          };
        });
      update((s) => void (s.connection = { ...s.connection, lastSyncAt: now() }));
      return runs;
    },
  };
}
