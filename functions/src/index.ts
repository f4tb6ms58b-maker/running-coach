import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { setGlobalOptions } from "firebase-functions/v2";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { NotAllowed, disconnect, finishConnect, startConnect, type Deps } from "./core/connection";
import { sealer } from "./core/crypto";
import { garminClient } from "./core/garminClient";
import { firestoreRepo } from "./firestoreRepo";
import { APP_URL, GARMIN_CLIENT_ID, GARMIN_CLIENT_SECRET, GARMIN_REDIRECT_URI, GARMIN_TOKEN_KEY, REGION } from "./config";

initializeApp();
setGlobalOptions({ region: REGION, maxInstances: 5 });

const secrets = [GARMIN_CLIENT_SECRET, GARMIN_TOKEN_KEY];

/** Built per request: secrets are only readable at run time, not when the module loads. */
function deps(): Deps {
  return {
    repo: firestoreRepo(getFirestore()),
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

/** Step 1: the app asks where to send the trainee; the answer is Garmin's consent page. */
export const garminConnectStart = onCall({ secrets }, async (req) => {
  const uid = signedIn(req.auth?.uid);
  try {
    return { url: await startConnect(deps(), uid) };
  } catch (e) {
    if (e instanceof NotAllowed) throw new HttpsError("permission-denied", e.message);
    throw e;
  }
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
