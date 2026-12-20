import { type Firestore, FieldValue } from "firebase-admin/firestore";
import type { PendingHandshake, Repo, StatusDoc, StoredConnection } from "./core/connection";
import { HOURLY_QUOTA, type ExportRepo, type StoredExport } from "./core/exports";
import type { ActivityRepo } from "./core/push";
import type { CompletedRun, PlannedRun } from "../../src/domain/types";

/**
 * Where the server keeps Garmin data (all out of the browser's reach, see firestore.rules):
 *   garminConnections/{uid}        sealed tokens and the Garmin user id
 *   garminUsers/{garminUserId}     { uid }: whom a webhook from Garmin is about
 *   garminOauthStates/{state}      a started handshake, single use, 10 minutes
 *   garminQuota/{uid}              { windowStart, count }: requests this hour
 *   trainees/{uid}/garmin/connection   the status the trainee and coach see
 *   trainees/{uid}/garmin/export_{runId}   where each sent workout stands
 */
export function firestoreRepo(db: Firestore): Repo {
  const conn = (uid: string) => db.doc(`garminConnections/${uid}`);
  const index = (garminUserId: string) => db.doc(`garminUsers/${garminUserId}`);
  return {
    async role(uid) {
      const r = (await db.doc(`users/${uid}`).get()).get("role");
      return r === "athlete" || r === "coach" ? r : null;
    },
    async coachOf(traineeUid) {
      const c = (await db.doc(`trainees/${traineeUid}`).get()).get("coachUid");
      return typeof c === "string" ? c : null;
    },
    async saveHandshake(state, h) {
      await db.doc(`garminOauthStates/${state}`).set(h);
    },
    takeHandshake(state) {
      const ref = db.doc(`garminOauthStates/${state}`);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        tx.delete(ref);
        return snap.data() as PendingHandshake;
      });
    },
    async getConnection(uid) {
      const snap = await conn(uid).get();
      return snap.exists ? (snap.data() as StoredConnection) : null;
    },
    async saveConnection(uid, c) {
      const batch = db.batch();
      batch.set(conn(uid), c);
      batch.set(index(c.garminUserId), { uid });
      await batch.commit();
    },
    replaceTokens(uid, expected, next) {
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(conn(uid));
        if (!snap.exists || snap.get("refreshToken") !== expected) return false;
        tx.update(conn(uid), next);
        return true;
      });
    },
    async deleteConnection(uid) {
      const snap = await conn(uid).get();
      const batch = db.batch();
      const garminUserId = snap.get("garminUserId");
      if (typeof garminUserId === "string") batch.delete(index(garminUserId));
      batch.delete(conn(uid));
      await batch.commit();
    },
    async traineeForGarminUser(garminUserId) {
      const uid = (await index(garminUserId).get()).get("uid");
      return typeof uid === "string" ? uid : null;
    },
    async setStatus(uid, s: StatusDoc) {
      // The message is cleared when not given; the last sync time and permissions stay.
      await db.doc(`trainees/${uid}/garmin/connection`).set(
        {
          status: s.status,
          message: s.message ?? FieldValue.delete(),
          ...(s.lastSyncAt ? { lastSyncAt: s.lastSyncAt } : {}),
          ...(s.permissions ? { permissions: s.permissions } : {}),
          updatedAt: Date.now(),
        },
        { merge: true },
      );
    },
  };
}

export function firestoreExportRepo(db: Firestore): ExportRepo {
  const ref = (uid: string, runId: string) => db.doc(`trainees/${uid}/garmin/export_${runId}`);
  return {
    async getExport(uid, runId) {
      const snap = await ref(uid, runId).get();
      return snap.exists ? (snap.data() as StoredExport) : null;
    },
    beginExport(uid, runId, hash, now, busyMs) {
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref(uid, runId));
        const before = snap.exists ? (snap.data() as StoredExport) : null;
        if (before?.status === "pending" && now - before.at < busyMs) return "busy" as const;
        tx.set(ref(uid, runId), { ...(before ?? {}), status: "pending", hash, at: now, error: FieldValue.delete() }, { merge: true });
        return before;
      });
    },
    async setExport(uid, runId, e) {
      await ref(uid, runId).set(e); // whole doc: fields left out are gone
    },
    async deleteExport(uid, runId) {
      await ref(uid, runId).delete();
    },
    takeQuota(uid, now) {
      const q = db.doc(`garminQuota/${uid}`);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(q);
        const start = snap.get("windowStart");
        const fresh = typeof start !== "number" || now - start >= 3_600_000;
        const count = fresh ? 0 : Number(snap.get("count")) || 0;
        if (count >= HOURLY_QUOTA) return false;
        tx.set(q, { windowStart: fresh ? now : start, count: count + 1 });
        return true;
      });
    },
  };
}

export function firestoreActivityRepo(db: Firestore): ActivityRepo {
  const status = (uid: string) => db.doc(`trainees/${uid}/garmin/connection`);
  return {
    async plannedRuns(uid) {
      const runs = (await db.doc(`trainees/${uid}`).get()).get("plan.runs");
      return Array.isArray(runs) ? (runs as PlannedRun[]) : [];
    },
    async runsOn(uid, dates) {
      const out: CompletedRun[] = [];
      // "in" takes up to 30 values; a push covers a few days at most.
      for (let i = 0; i < dates.length; i += 30) {
        const snap = await db.collection(`trainees/${uid}/runs`).where("date", "in", dates.slice(i, i + 30)).get();
        snap.forEach((doc) => out.push({ id: doc.id, ...(doc.data() as Omit<CompletedRun, "id">) }));
      }
      return out;
    },
    async createRun(uid, id, run) {
      try {
        await db.doc(`trainees/${uid}/runs/${id}`).create(run);
        return true;
      } catch (e) {
        if ((e as { code?: number }).code === 6) return false; // ALREADY_EXISTS
        throw e;
      }
    },
    async touchSync(uid, at) {
      await status(uid).set({ lastSyncAt: at }, { merge: true });
    },
    async setPermissions(uid, permissions) {
      await status(uid).set({ permissions, updatedAt: Date.now() }, { merge: true });
    },
  };
}
