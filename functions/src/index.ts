import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { setGlobalOptions } from "firebase-functions/v2";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { NotAllowed, disconnect, finishConnect, startConnect } from "./core/connection";
import { BadRequest, TooMany, exportWorkout, removeExport, type ExportDeps } from "./core/exports";
import { sealer } from "./core/crypto";
import { garminClient } from "./core/garminClient";
import { firestoreActivityRepo, firestoreExportRepo, firestoreRepo } from "./firestoreRepo";
import { handlePush, tokenMatches, type PushDeps } from "./core/push";
import { APP_URL, GARMIN_CLIENT_ID, GARMIN_CLIENT_SECRET, GARMIN_PUSH_TOKEN, GARMIN_REDIRECT_URI, GARMIN_TOKEN_KEY, REGION } from "./config";

initializeApp();
setGlobalOptions({ region: REGION, maxInstances: 5 });

const secrets = [GARMIN_CLIENT_SECRET, GARMIN_TOKEN_KEY];

/** Built per request: secrets are only readable at run time, not when the module loads. */
function deps(): ExportDeps & PushDeps {
  const db = getFirestore();
  return {
    repo: firestoreRepo(db),
    exports: firestoreExportRepo(db),
    activities: firestoreActivityRepo(db),
    garmin: garminClient({
      clientId: GARMIN_CLIENT_ID.value(),
      clientSecret: GARMIN_CLIENT_SECRET.value(),
      redirectUri: GARMIN_REDIRECT_URI.value(),
    }),
    sealer: sealer(GARMIN_TOKEN_KEY.value()),
    now: Date.now,
  };
}

function signedIn(uid: string | undefined): string {
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first");
  return uid;
}

/** Our refusals as the codes the app's callable client understands; anything else stays internal. */
async function answer<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof NotAllowed) throw new HttpsError("permission-denied", e.message);
    if (e instanceof BadRequest) throw new HttpsError("invalid-argument", e.message);
    if (e instanceof TooMany) throw new HttpsError("resource-exhausted", e.message);
    throw e;
  }
}

const field = (data: unknown, key: string): unknown => (typeof data === "object" && data !== null ? (data as Record<string, unknown>)[key] : undefined);
const text = (data: unknown, key: string): string => {
  const v = field(data, key);
  if (typeof v !== "string") throw new HttpsError("invalid-argument", key);
  return v;
};

/** Step 1: the app asks where to send the trainee; the answer is Garmin's consent page. */
export const garminConnectStart = onCall({ secrets }, async (req) => {
  const uid = signedIn(req.auth?.uid);
  return answer(async () => ({ url: await startConnect(deps(), uid) }));
});

/** Step 2: Garmin sends the browser back here; we finish and return the trainee to the app. */
export const garminCallback = onRequest({ secrets }, async (req, res) => {
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  const outcome = await finishConnect(deps(), { code: str(req.query.code), state: str(req.query.state), error: str(req.query.error) });
  const back = new URL(APP_URL.value());
  back.searchParams.set("garmin", outcome);
  back.hash = "profile";
  res.redirect(302, back.toString());
});

/** The trainee disconnects from inside the app. */
export const garminDisconnect = onCall({ secrets }, async (req) => {
  await disconnect(deps(), signedIn(req.auth?.uid));
  return { ok: true };
});

/** The trainee or their coach sends a planned workout to the trainee's Garmin calendar. */
export const garminExportWorkout = onCall({ secrets }, async (req) => {
  const caller = signedIn(req.auth?.uid);
  const input = { traineeUid: text(req.data, "traineeUid"), runId: text(req.data, "runId"), date: text(req.data, "date"), workout: field(req.data, "workout") };
  return answer(async () => {
    const e = await exportWorkout(deps(), caller, input);
    return { status: e.status, hash: e.hash, at: e.at, ...(e.error ? { error: e.error } : {}) };
  });
});

/** A sent workout's planned run was deleted: take the workout off Garmin. */
export const garminRemoveWorkout = onCall({ secrets }, async (req) => {
  const caller = signedIn(req.auth?.uid);
  const traineeUid = text(req.data, "traineeUid");
  const runId = text(req.data, "runId");
  await answer(() => removeExport(deps(), caller, traineeUid, runId));
  return { ok: true };
});

/**
 * Garmin pushes here: new activities, users who disconnected in Garmin Connect, and permission
 * changes. Garmin retries on errors, which is safe: everything here can be received twice.
 */
export const garminPush = onRequest({ secrets: [...secrets, GARMIN_PUSH_TOKEN], maxInstances: 3 }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).end();
    return;
  }
  if (!tokenMatches(req.query.token, GARMIN_PUSH_TOKEN.value())) {
    res.status(401).end();
    return;
  }
  try {
    const result = await handlePush(deps(), req.body);
    console.info("garmin push", result);
    res.status(200).end();
  } catch (e) {
    if (e instanceof RangeError) {
      res.status(413).end();
      return;
    }
    console.error("garmin push failed", e);
    res.status(500).end(); // Garmin will send it again
  }
});
