/**
 * Cloud backend on Firebase (anonymous Auth + Firestore). Loaded only when configured.
 *
 * Data model:
 *   athletes/{id}            { profile: Athlete|null, plan: TrainingPlan|null, createdAt }
 *   athletes/{id}/runs/{id}  CompletedRun (without id)
 *
 * There are no accounts and no roles: the random id in the link (?p=<id>) is the key.
 * Whoever opens the link (runner, coach) is signed in anonymously and can see and change
 * everything. firestore.rules keep anyone without the id out and check the data's shape.
 */
import { type FirebaseOptions, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInAnonymously } from "firebase/auth";
import {
  addDoc,
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  initializeFirestore,
  limit,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import type { Athlete, CompletedRun, TrainingPlan } from "../../domain/types";
import type { ActivityItem, ActivityLog, AthleteData, AthleteStore, Session } from "../types";

const LINK_KEY = "runcoach.v1.sharedId";
const PARAM = "p";

/** Firebase errors in plain Hebrew. */
function friendly(e: unknown): Error {
  const code = (e as { code?: string })?.code ?? "";
  if (code.includes("permission-denied")) return new Error("השרת דחה את השינוי: נתון לא תקין או קישור שגוי.");
  if (code.includes("unavailable")) return new Error("אין חיבור לשרת. בודקים את האינטרנט ומנסים שוב.");
  if (code.includes("not-found")) return new Error("לא נמצאו נתונים לקישור הזה.");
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

function activityLog(db: Firestore, id: string): ActivityLog {
  const col = collection(db, "athletes", id, "activity");
  return {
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
    add: (who, text) => settle(addDoc(col, { who: who.slice(0, 30), text: text.slice(0, 300), at: serverTimestamp() })).catch(() => {}),
  };
}

function athleteStore(db: Firestore, id: string): AthleteStore {
  const ref = doc(db, "athletes", id);
  const runs = collection(ref, "runs");
  return {
    athleteId: id,
    activity: activityLog(db, id),
    subscribe(listener, onError) {
      let main: { athlete: Athlete | null; plan: TrainingPlan | null } | null = null;
      let completed: CompletedRun[] | null = null;
      const push = () => main && completed && listener({ ...main, completed } satisfies AthleteData);
      const unDoc = onSnapshot(
        ref,
        (snap) => {
          if (!snap.exists()) return onError(new Error("לא נמצאו נתונים לקישור הזה. ייתכן שהקישור שגוי."));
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
    saveProfile: (athlete) => settle(updateDoc(ref, { profile: { ...athlete, id } })),
    savePlan: (plan) => settle(updateDoc(ref, { plan: { ...plan, athleteId: id } })),
    addRun: (run) => settle(addDoc(runs, run)),
    deleteRun: (runId) => settle(deleteDoc(doc(runs, runId))),
  };
}

/** Creates a new shared page, copying whatever this browser already has, and returns its id. */
async function createShared(db: Firestore, seed: AthleteData | null): Promise<string> {
  const ref = doc(collection(db, "athletes")); // random, unguessable id: it is the key
  const id = ref.id;
  const batch = writeBatch(db);
  batch.set(ref, {
    profile: seed?.athlete ? { ...seed.athlete, id } : null,
    plan: seed?.plan ? { ...seed.plan, athleteId: id } : null,
    createdAt: serverTimestamp(),
  });
  for (const run of seed?.completed ?? []) {
    const copy: Partial<CompletedRun> = { ...run };
    delete copy.id;
    batch.set(doc(collection(ref, "runs")), copy);
  }
  await batch.commit().catch((e) => Promise.reject(friendly(e)));
  return id;
}

function forgetLink() {
  try {
    localStorage.removeItem(LINK_KEY);
  } catch {
    /* storage blocked: nothing to forget */
  }
}

function rememberLink(id: string) {
  try {
    localStorage.setItem(LINK_KEY, id);
  } catch {
    /* storage blocked: the link in the address bar still works */
  }
}

function readLinkId(): string | null {
  const fromUrl = new URLSearchParams(location.search).get(PARAM);
  try {
    if (fromUrl) rememberLink(fromUrl);
    return fromUrl ?? localStorage.getItem(LINK_KEY);
  } catch {
    return fromUrl;
  }
}

function linkFor(id: string): string {
  const url = new URL(location.href);
  url.search = `?${PARAM}=${encodeURIComponent(id)}`;
  url.hash = "";
  return url.href;
}

export function startSharedSession(
  config: FirebaseOptions,
  emulators: boolean,
  localSeed: () => AthleteData | null,
  onChange: (s: Session) => void,
): () => void {
  const app = initializeApp(config);
  const auth = getAuth(app);
  // A local cache on the device: the page opens with the last data even offline, and syncs when back.
  let db: Firestore;
  try {
    db = initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    db = initializeFirestore(app, { ignoreUndefinedProperties: true });
  }
  if (emulators) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }

  let id = readLinkId();
  const show = () => {
    if (!id) {
      onChange({
        kind: "start",
        create: async () => {
          id = await createShared(db, localSeed());
          rememberLink(id);
          history.replaceState(null, "", linkFor(id));
          show();
        },
      });
      return;
    }
    const current = id;
    onChange({
      kind: "shared",
      store: athleteStore(db, current),
      shareLink: linkFor(current),
      leave: () => {
        forgetLink();
        id = null;
        history.replaceState(null, "", location.pathname);
        show();
      },
    });
  };

  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      signInAnonymously(auth).catch((e: Error) =>
        onChange({ kind: "error", message: `לא ניתן להתחבר (${e.message}). צריך להפעיל כניסה אנונימית ב-Firebase.` }),
      );
      return;
    }
    if (id) history.replaceState(null, "", linkFor(id) + location.hash);
    show();
  });
}
