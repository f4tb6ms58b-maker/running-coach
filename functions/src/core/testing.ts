import { finishConnect, startConnect, type PendingHandshake, type Repo, type StatusDoc, type StoredConnection } from "./connection";
import type { Sealer } from "./crypto";
import type { ExportDeps, ExportRepo, StoredExport } from "./exports";
import { HOURLY_QUOTA } from "./exports";
import type { GarminClient, Tokens } from "./garminClient";
import type { ActivityRepo, PushDeps } from "./push";
import type { CompletedRun, PlannedRun } from "../../../src/domain/types";

/** In-memory stand-ins for Firestore, Garmin and the token key, shared by the tests. */

/** The Repo contract kept in memory. */
export function memoryRepo() {
  const users = new Map<string, "athlete" | "coach">([["t1", "athlete"], ["t2", "athlete"], ["c1", "coach"]]);
  const coaches = new Map([["t1", "c1"]]);
  const handshakes = new Map<string, PendingHandshake>();
  const conns = new Map<string, StoredConnection>();
  const index = new Map<string, string>();
  const status = new Map<string, StatusDoc>();
  const repo: Repo = {
    role: async (uid) => users.get(uid) ?? null,
    coachOf: async (uid) => coaches.get(uid) ?? null,
    saveHandshake: async (s, h) => void handshakes.set(s, h),
    takeHandshake: async (s) => {
      const h = handshakes.get(s) ?? null;
      handshakes.delete(s);
      return h;
    },
    getConnection: async (uid) => (conns.has(uid) ? { ...conns.get(uid)! } : null),
    saveConnection: async (uid, c) => {
      conns.set(uid, { ...c });
      index.set(c.garminUserId, uid);
    },
    replaceTokens: async (uid, expected, next) => {
      const c = conns.get(uid);
      if (!c || c.refreshToken !== expected) return false;
      conns.set(uid, { ...c, ...next });
      return true;
    },
    deleteConnection: async (uid) => {
      const c = conns.get(uid);
      if (c) index.delete(c.garminUserId);
      conns.delete(uid);
    },
    traineeForGarminUser: async (g) => index.get(g) ?? null,
    setStatus: async (uid, s) => void status.set(uid, s),
  };
  return { repo, handshakes, conns, index, status };
}

/** Marks sealed values visibly so tests can see nothing is stored in the clear. */
export function memoryExports() {
  const docs = new Map<string, StoredExport>();
  const quota = new Map<string, number>();
  const key = (uid: string, runId: string) => `${uid}/${runId}`;
  const repo: ExportRepo = {
    getExport: async (uid, runId) => docs.get(key(uid, runId)) ?? null,
    beginExport: async (uid, runId, hash, now, busyMs) => {
      const before = docs.get(key(uid, runId)) ?? null;
      if (before?.status === "pending" && now - before.at < busyMs) return "busy";
      const { error: _drop, ...kept } = before ?? ({} as Partial<StoredExport>);
      docs.set(key(uid, runId), { ...kept, status: "pending", hash, at: now });
      return before;
    },
    setExport: async (uid, runId, e) => void docs.set(key(uid, runId), { ...e }),
    deleteExport: async (uid, runId) => void docs.delete(key(uid, runId)),
    // One window for the whole test; enough to see the budget run out.
    takeQuota: async (uid) => {
      const used = quota.get(uid) ?? 0;
      if (used >= HOURLY_QUOTA) return false;
      quota.set(uid, used + 1);
      return true;
    },
  };
  return { repo, docs };
}

export function memoryActivities() {
  const planned = new Map<string, PlannedRun[]>();
  const runs = new Map<string, CompletedRun[]>();
  const synced = new Map<string, number>();
  const permissions = new Map<string, string[]>();
  const repo: ActivityRepo = {
    plannedRuns: async (uid) => planned.get(uid) ?? [],
    runsOn: async (uid, dates) => (runs.get(uid) ?? []).filter((r) => dates.includes(r.date)),
    createRun: async (uid, id, run) => {
      const list = runs.get(uid) ?? [];
      if (list.some((r) => r.id === id)) return false;
      runs.set(uid, [...list, { id, ...run }]);
      return true;
    },
    touchSync: async (uid, at) => void synced.set(uid, at),
    setPermissions: async (uid, p) => void permissions.set(uid, p),
  };
  return { repo, planned, runs, synced, permissions };
}

export const fakeSealer: Sealer = {
  seal: (p) => `sealed(${p})`,
  open: (s) => {
    const m = /^sealed\((.*)\)$/.exec(s);
    if (!m) throw new Error("not sealed");
    return m[1];
  },
};

export const DAY = 86_400_000;

export function setup(garminOverrides: Partial<GarminClient> = {}) {
  const mem = memoryRepo();
  let clock = 10 * DAY;
  const log: string[] = [];
  let n = 0;
  let workouts = 0;
  const tokens = (): Tokens => {
    n++;
    return { accessToken: `a${n}`, refreshToken: `r${n}`, accessExpiresAt: clock + DAY, refreshExpiresAt: clock + 90 * DAY };
  };
  const garmin = {
    authorizeUrl: (state: string, challenge: string) => `https://garmin.test/?state=${state}&challenge=${challenge}`,
    exchangeCode: async () => tokens(),
    refresh: async () => {
      log.push("refresh");
      return tokens();
    },
    userId: async () => "g-1",
    permissions: async () => ["WORKOUT_IMPORT"],
    deleteRegistration: async (t: string) => void log.push(`deregister ${t}`),
    putWorkout: async (t: string, w: { workoutName: string }, id?: string) => {
      log.push(`${id ? `put ${id}` : "create"} ${w.workoutName} with ${t}`);
      return id ?? `w${++workouts}`;
    },
    schedule: async (_t: string, id: string, date: string) => {
      log.push(`schedule ${id} ${date}`);
      return `s-${id}-${date}`;
    },
    unschedule: async (_t: string, scheduleId: string) => void log.push(`unschedule ${scheduleId}`),
    deleteWorkout: async (_t: string, id: string) => void log.push(`delete ${id}`),
    ...garminOverrides,
  } as GarminClient;
  const ex = memoryExports();
  const act = memoryActivities();
  const d: ExportDeps & PushDeps = { repo: mem.repo, exports: ex.repo, activities: act.repo, garmin, sealer: fakeSealer, now: () => clock };
  return { d, mem, ex, act, log, tick: (ms: number) => (clock += ms) };
}


/** Runs the whole connect handshake for a trainee. */
export async function connect(s: ReturnType<typeof setup>, uid = "t1") {
  const url = new URL(await startConnect(s.d, uid));
  return finishConnect(s.d, { code: "c", state: url.searchParams.get("state")! });
}
