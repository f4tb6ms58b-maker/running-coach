/**
 * Cloud backend on Firebase (Auth with username + password, Firestore). Loaded only when configured.
 *
 * Data model:
 *   users/{uid}                     { username, displayName, role: "coach"|"athlete", createdAt }
 *   trainees/{uid}                  { profile, plan, coachUid|null, displayName, createdAt }   one per trainee
 *   trainees/{uid}/runs/{id}        CompletedRun (without id)
 *   trainees/{uid}/activity/{id}    { who, text, at, by }   who changed what
 *   athletes/{id}                   old link pages: read-only, only to move them into an account
 *
 * A trainee sees and edits their own data; the coach they picked sees and edits it too.
 * firestore.rules enforce this on the server.
 */
import { type FirebaseOptions, initializeApp } from "firebase/app";
import {
  type Auth,
  type User,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import {
  addDoc,
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, type Functions } from "firebase/functions";
import { loginEmail, normalizeUsername } from "../../domain/accountRules";
import { garminMode } from "../../integrations/garmin/mode";
import type { GarminProvider } from "../../integrations/garmin/types";
import { mockGarminFor } from "../storage";
import { liveGarmin } from "./garminLive";
import { normalizeRun, runTitle } from "../../domain/qualitySessions";
import type { Athlete, CompletedRun, PlannedRun, TrainingPlan } from "../../domain/types";
import type {
  Account,
  AccountApi,
  ActivityItem,
  ActivityLog,
  AthleteData,
  AthleteStore,
  CoachEntry,
  Role,
  Session,
  TraineeEntry,
} from "../types";

const LINK_KEY = "runcoach.v1.sharedId";
const LINK_DISMISSED_KEY = "runcoach.v1.sharedIdDismissed";
const PARAM = "p";

/** Firebase errors in plain Hebrew. */
function friendly(e: unknown): Error {
  const code = (e as { code?: string })?.code ?? "";
  if (code === "auth/email-already-in-use") return new Error("שם המשתמש הזה כבר תפוס. נסו שם אחר.");
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found" || code === "auth/invalid-email")
    return new Error("שם משתמש או סיסמה שגויים.");
  if (code === "auth/too-many-requests") return new Error("יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.");
  if (code === "auth/weak-password") return new Error("הסיסמה קצרה מדי: לפחות 6 תווים.");
  if (code === "auth/network-request-failed") return new Error("אין חיבור לאינטרנט. בודקים ומנסים שוב.");
  if (code === "auth/operation-not-allowed") return new Error("ההרשמה כבויה בשרת: צריך להפעיל ב-Firebase כניסה עם Email/Password.");
  if (code.includes("permission-denied")) return new Error("השרת דחה את הפעולה: אין הרשאה או נתון לא תקין.");
  if (code.includes("unavailable")) return new Error("אין חיבור לשרת. בודקים את האינטרנט ומנסים שוב.");
  if (code.includes("not-found")) return new Error("לא נמצאו נתונים.");
  return e instanceof Error ? e : new Error(String(e));
}

/**
 * A write shows up on screen at once (Firestore applies it locally), but its promise waits for
 * the server. Offline, that would leave a form spinning forever, so stop waiting after a few
 * seconds: Firestore keeps retrying while the page is open.
 */
function settle(write: Promise<unknown>): Promise<void> {
  const done = write.then(() => undefined, (e) => Promise.reject(friendly(e)));
  done.catch(() => {}); // a rejection after the timeout is reverted on screen by the live listener
  return Promise.race([done, new Promise<void>((r) => setTimeout(r, 4000))]);
}

function activityLog(db: Firestore, traineeUid: string, author: Account): ActivityLog {
  const col = collection(db, "trainees", traineeUid, "activity");
  return {
    author: author.displayName,
    subscribe(listener) {
      return onSnapshot(
        query(col, orderBy("at", "desc"), limit(30)),
        (snap) =>
          listener(
            snap.docs.map((d): ActivityItem => {
              const v = d.data({ serverTimestamps: "estimate" });
              return { id: d.id, who: String(v.who ?? ""), text: String(v.text ?? ""), at: v.at?.toMillis?.() ?? null };
            }),
          ),
        () => listener([]), // the log is a nicety: never break the page over it
      );
    },
    add: (_who, text) =>
      settle(addDoc(col, { who: author.displayName.slice(0, 30), text: text.slice(0, 300), at: serverTimestamp(), by: author.uid })).catch(() => {}),
  };
}

function traineeStore(db: Firestore, uid: string, author: Account, garmin: GarminProvider | undefined): AthleteStore {
  const ref = doc(db, "trainees", uid);
  const runs = collection(ref, "runs");
  return {
    athleteId: uid,
    garmin,
    activity: activityLog(db, uid, author),
    subscribe(listener, onError) {
      let main: { athlete: Athlete | null; plan: TrainingPlan | null } | null = null;
      let completed: CompletedRun[] | null = null;
      const push = () => main && completed && listener({ ...main, completed } satisfies AthleteData);
      const unDoc = onSnapshot(
        ref,
        (snap) => {
          if (!snap.exists()) return onError(new Error("לא נמצאו נתונים למתאמן הזה."));
          const d = snap.data();
          main = { athlete: (d.profile as Athlete | null) ?? null, plan: (d.plan as TrainingPlan | null) ?? null };
          push();
        },
        (e) => onError(friendly(e)),
      );
      const unRuns = onSnapshot(
        runs,
        (snap) => {
          completed = snap.docs.map((r) => ({ ...(r.data() as Omit<CompletedRun, "id">), id: r.id }));
          push();
        },
        (e) => onError(friendly(e)),
      );
      return () => {
        unDoc();
        unRuns();
      };
    },
    saveProfile: (athlete) => settle(updateDoc(ref, { profile: { ...athlete, id: uid } })),
    savePlan: (plan) => settle(updateDoc(ref, { plan: { ...plan, athleteId: uid } })),
    addRun: (run) => settle(addDoc(runs, run)),
    deleteRun: (runId) => settle(deleteDoc(doc(runs, runId))),
    // The rules let a logged run be added or removed, not rewritten: both at once, or neither.
    replaceRun: ({ id, ...run }) => settle(writeBatch(db).set(doc(runs), run).delete(doc(runs, id)).commit()),
    linkRun: (runId, plannedRunId) => settle(updateDoc(doc(runs, runId), { plannedRunId: plannedRunId ?? deleteField() })),
  };
}

// --- old shared links -------------------------------------------------------------------------

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function storageSet(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage blocked */
  }
}

/** Remember an old link opened on this device, so its plan can move into the account. */
function rememberLinkFromUrl() {
  const fromUrl = new URLSearchParams(location.search).get(PARAM);
  if (fromUrl) {
    storageSet(LINK_KEY, fromUrl);
    history.replaceState(null, "", location.pathname + location.hash);
  }
}

/** "…?p=abc" or a bare id → the id. */
export function linkId(linkOrId: string): string | null {
  const s = linkOrId.trim();
  if (!s) return null;
  try {
    const p = new URL(s).searchParams.get(PARAM);
    if (p) return p;
  } catch {
    /* not a URL: maybe a bare id */
  }
  return /^[A-Za-z0-9]{10,40}$/.test(s) ? s : null;
}

async function importLegacy(db: Firestore, uid: string, id: string): Promise<void> {
  const old = await getDoc(doc(db, "athletes", id)).catch((e) => Promise.reject(friendly(e)));
  if (!old.exists()) throw new Error("לא נמצאה תוכנית בקישור הזה.");
  const d = old.data();
  const oldRuns = await getDocs(collection(db, "athletes", id, "runs")).catch((e) => Promise.reject(friendly(e)));
  const ref = doc(db, "trainees", uid);
  const batch = writeBatch(db);
  const profile = d.profile as Athlete | null;
  const plan = d.plan as TrainingPlan | null;
  batch.update(ref, {
    profile: profile ? { ...profile, id: uid } : null,
    plan: plan ? { ...plan, athleteId: uid } : null,
  });
  for (const r of oldRuns.docs) batch.set(doc(collection(ref, "runs")), r.data());
  await batch.commit().catch((e) => Promise.reject(friendly(e)));
}

// --- the session ------------------------------------------------------------------------------

function traineeEntry(uid: string, d: Record<string, unknown>, today: string): TraineeEntry {
  const profile = d.profile as Athlete | null;
  const plan = d.plan as TrainingPlan | null;
  const runs: PlannedRun[] = (plan?.runs ?? []).map(normalizeRun);
  const next = runs.find((r) => r.date >= today);
  return {
    uid,
    name: profile?.name || String(d.displayName ?? "") || "מתאמן חדש",
    goalDistanceKm: plan?.settings.goalDistanceKm,
    next: next && { date: next.date, title: runTitle(next), distanceKm: next.distanceKm },
    endDate: runs.at(-1)?.date,
  };
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function accountApi(auth: Auth, db: Firestore, functions: Functions | null, account: Account): AccountApi {
  const stores = new Map<string, AthleteStore>();
  const mine = doc(db, "trainees", account.uid);
  return {
    account,
    signOut: () => signOut(auth),
    storeFor(uid) {
      let s = stores.get(uid);
      if (!s) stores.set(uid, (s = traineeStore(db, uid, account, functions ? liveGarmin(db, functions, uid) : mockGarminFor(uid))));
      return s;
    },

    async listCoaches() {
      const snap = await getDocs(query(collection(db, "users"), where("role", "==", "coach"))).catch((e) => Promise.reject(friendly(e)));
      return snap.docs
        .map((d): CoachEntry => ({ uid: d.id, displayName: String(d.data().displayName ?? ""), username: String(d.data().username ?? "") }))
        .sort((a, b) => a.displayName.localeCompare(b.displayName, "he"));
    },
    watchMyCoach(listener) {
      let cancelled = false;
      const un = onSnapshot(
        mine,
        async (snap) => {
          const coachUid = snap.data()?.coachUid as string | null | undefined;
          if (!coachUid) return listener(null);
          const c = await getDoc(doc(db, "users", coachUid)).catch(() => null);
          if (cancelled) return;
          const v = c?.data();
          listener(v ? { uid: coachUid, displayName: String(v.displayName ?? ""), username: String(v.username ?? "") } : null);
        },
        () => listener(null),
      );
      return () => {
        cancelled = true;
        un();
      };
    },
    setCoach: (coachUid) => settle(updateDoc(mine, { coachUid })),
    legacyLinkId: () => {
      const id = storageGet(LINK_KEY);
      return id && storageGet(LINK_DISMISSED_KEY) !== id ? id : null;
    },
    async importLegacy(linkOrId) {
      const id = linkId(linkOrId);
      if (!id) throw new Error("זה לא נראה כמו קישור לתוכנית.");
      await importLegacy(db, account.uid, id);
      storageSet(LINK_KEY, null);
    },
    dismissLegacy() {
      const id = storageGet(LINK_KEY);
      if (id) storageSet(LINK_DISMISSED_KEY, id);
    },

    watchTrainees(listener, onError) {
      return onSnapshot(
        query(collection(db, "trainees"), where("coachUid", "==", account.uid)),
        (snap) => {
          const today = todayIso();
          listener(snap.docs.map((d) => traineeEntry(d.id, d.data(), today)).sort((a, b) => a.name.localeCompare(b.name, "he")));
        },
        (e) => onError(friendly(e)),
      );
    },
    releaseTrainee: (uid) => settle(updateDoc(doc(db, "trainees", uid), { coachUid: null })),
  };
}

export function startCloudSession(config: FirebaseOptions, emulators: boolean, onChange: (s: Session) => void): () => void {
  const app = initializeApp(config);
  const auth = getAuth(app);
  // A local cache on the device: the page opens with the last data even offline, and syncs when back.
  let db: Firestore;
  try {
    db = initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    db = initializeFirestore(app, { ignoreUndefinedProperties: true });
  }
  // Garmin's server functions, only in builds that use the live connection.
  const functions = garminMode() === "live" ? getFunctions(app, "europe-west1") : null;
  if (emulators) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
    if (functions) connectFunctionsEmulator(functions, "127.0.0.1", 5001);
  }
  rememberLinkFromUrl();

  /** While an account is being created, wait for its profile documents before showing it. */
  let creating: Promise<unknown> | null = null;

  const authApi = {
    async signIn(username: string, password: string) {
      await signInWithEmailAndPassword(auth, loginEmail(username), password).catch((e) => Promise.reject(friendly(e)));
    },
    async signUp({ username, password, displayName, role }: { username: string; password: string; displayName: string; role: Role }) {
      let release!: () => void;
      creating = new Promise<void>((r) => (release = r));
      try {
        const cred = await createUserWithEmailAndPassword(auth, loginEmail(username), password).catch((e) => Promise.reject(friendly(e)));
        const uid = cred.user.uid;
        const batch = writeBatch(db);
        const name = displayName.trim();
        batch.set(doc(db, "users", uid), { username: normalizeUsername(username), displayName: name, role, createdAt: serverTimestamp() });
        if (role === "athlete") {
          batch.set(doc(db, "trainees", uid), { profile: null, plan: null, coachUid: null, displayName: name, createdAt: serverTimestamp() });
        }
        await batch.commit().catch(async (e) => {
          await cred.user.delete().catch(() => {}); // let them try again with the same username
          return Promise.reject(friendly(e));
        });
      } finally {
        release();
        creating = null;
      }
    },
  };

  const show = async (user: User | null) => {
    if (!user || user.isAnonymous) {
      onChange({ kind: "signedOut", auth: authApi });
      return;
    }
    if (creating) await creating;
    const snap = await getDoc(doc(db, "users", user.uid)).catch(() => null);
    const v = snap?.data();
    if (!v) {
      // The account exists but its profile was never written (an interrupted sign-up).
      await signOut(auth);
      return;
    }
    const account: Account = { uid: user.uid, username: String(v.username), displayName: String(v.displayName), role: v.role as Role };
    onChange({ kind: "account", api: accountApi(auth, db, functions, account) });
  };

  return onAuthStateChanged(auth, (user) => {
    onChange({ kind: "loading" });
    show(user).catch((e: Error) => onChange({ kind: "error", message: friendly(e).message }));
  });
}
