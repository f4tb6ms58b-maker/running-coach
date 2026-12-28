/**
 * Local backend: everything in this browser's localStorage. Used when no cloud
 * backend is configured (and for the preview page). The UI never touches
 * localStorage directly: only this folder does.
 */
import { parseBackup, serializeBackup } from "../domain/backup";
import type { Athlete, CompletedRun, TrainingPlan } from "../domain/types";
import { garminMode } from "../integrations/garmin/mode";
import { MOCK_FAIL_KEY, mockGarmin } from "../integrations/garmin/mockProvider";
import type { GarminProvider } from "../integrations/garmin/types";
import type { AthleteData, AthleteStore, LocalExtras } from "./types";

const KEYS = {
  athlete: "runcoach.v1.athlete",
  plan: "runcoach.v1.plan",
  completed: "runcoach.v1.completedRuns",
} as const;

/** Used only when localStorage is unavailable, so the app still works for the session. */
const memory = new Map<string, string>();

function read<T>(key: string, fallback: T): T {
  try {
    let raw: string | null | undefined;
    try {
      raw = localStorage.getItem(key);
    } catch {
      raw = memory.get(key);
    }
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  const json = JSON.stringify(value);
  try {
    localStorage.setItem(key, json);
  } catch {
    memory.set(key, json); // storage unavailable (private mode, sandboxed frame)
  }
}

function remove(key: string): void {
  memory.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    // storage unavailable
  }
}

/** localStorage, or this session's memory when it is unavailable. */
export const safeStorage = {
  getItem(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return memory.get(key) ?? null;
    }
  },
  setItem(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      memory.set(key, value);
    }
  },
};

const mocks = new Map<string, GarminProvider>();
/** The simulated Garmin for this athlete when the build asks for it (VITE_GARMIN_MODE=mock). */
export function mockGarminFor(athleteId: string): GarminProvider | undefined {
  if (garminMode() !== "mock") return undefined;
  let g = mocks.get(athleteId);
  if (!g) mocks.set(athleteId, (g = mockGarmin(athleteId, { storage: safeStorage })));
  return g;
}

/** Mock Garmin: make every call fail, to see the error states. */
export const mockGarminFailing = {
  get: () => safeStorage.getItem(MOCK_FAIL_KEY) === "1",
  set: (on: boolean) => safeStorage.setItem(MOCK_FAIL_KEY, on ? "1" : "0"),
};

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const listeners = new Set<(d: AthleteData) => void>();
export const snapshot = (): AthleteData => ({
  athlete: read<Athlete | null>(KEYS.athlete, null),
  plan: read<TrainingPlan | null>(KEYS.plan, null),
  completed: read<CompletedRun[]>(KEYS.completed, []),
});
const emit = () => {
  const data = snapshot();
  listeners.forEach((l) => l(data));
};

// Another tab of the same browser changed the data.
try {
  addEventListener("storage", (e) => {
    if (e.key?.startsWith("runcoach.")) emit();
  });
} catch {
  // not in a browser
}

export const localStore: AthleteStore & LocalExtras = {
  get athleteId() {
    return read<Athlete | null>(KEYS.athlete, null)?.id ?? "local";
  },
  get garmin() {
    return mockGarminFor(this.athleteId);
  },
  subscribe(listener) {
    listeners.add(listener);
    listener(snapshot());
    return () => listeners.delete(listener);
  },
  async saveProfile(athlete) {
    write(KEYS.athlete, athlete);
    emit();
  },
  async savePlan(plan) {
    write(KEYS.plan, plan);
    emit();
  },
  async addRun(run) {
    write(KEYS.completed, [...read<CompletedRun[]>(KEYS.completed, []), { ...run, id: newId() }]);
    emit();
  },
  async deleteRun(id) {
    write(KEYS.completed, read<CompletedRun[]>(KEYS.completed, []).filter((r) => r.id !== id));
    emit();
  },
  async replaceRun(run) {
    write(KEYS.completed, read<CompletedRun[]>(KEYS.completed, []).map((r) => (r.id === run.id ? run : r)));
    emit();
  },
  async linkRun(id, plannedRunId) {
    write(
      KEYS.completed,
      read<CompletedRun[]>(KEYS.completed, []).map((r) => {
        if (r.id !== id) return r;
        const { plannedRunId: _old, ...rest } = r;
        return plannedRunId ? { ...rest, plannedRunId } : rest;
      }),
    );
    emit();
  },
  exportData: () => serializeBackup(snapshot()),
  importData(text) {
    const backup = parseBackup(text);
    write(KEYS.athlete, backup.athlete);
    write(KEYS.plan, backup.plan);
    write(KEYS.completed, backup.completed);
    emit();
  },
  clearAll() {
    [KEYS.athlete, KEYS.plan, KEYS.completed].forEach(remove);
    emit();
  },
};

/** Small device-only preferences (e.g. which athlete the coach had open). */
export const prefs = {
  get: (key: string): string | null => read<string | null>(`runcoach.pref.${key}`, null),
  set: (key: string, value: string | null) => (value === null ? remove(`runcoach.pref.${key}`) : write(`runcoach.pref.${key}`, value)),
};
