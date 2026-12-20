import { type Firestore, FieldValue } from "firebase-admin/firestore";
import type { PendingHandshake, Repo, StatusDoc, StoredConnection } from "./core/connection";

/**
 * Where the server keeps Garmin data (all out of the browser's reach, see firestore.rules):
 *   garminConnections/{uid}        sealed tokens and the Garmin user id
 *   garminUsers/{garminUserId}     { uid }: whom a webhook from Garmin is about
 *   garminOauthStates/{state}      a started handshake, single use, 10 minutes
 *   trainees/{uid}/garmin/connection   the status the trainee and coach see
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
      // Fields not given are cleared, except the last sync time, which stays.
      await db.doc(`trainees/${uid}/garmin/connection`).set(
        { status: s.status, message: s.message ?? FieldValue.delete(), ...(s.lastSyncAt ? { lastSyncAt: s.lastSyncAt } : {}), updatedAt: Date.now() },
        { merge: true },
      );
    },
  };
}
