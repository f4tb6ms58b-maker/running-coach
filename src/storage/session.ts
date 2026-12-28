import { cloudConfig, useEmulators } from "./cloud/config";
import { localStore, prefs } from "./storage";
import type { AuthApi, Session } from "./types";

/** Whether this device was signed in last time ("1" or "0"), to guess the first screen before the account code arrives. */
const SIGNED_IN = "signedIn";

/**
 * The single entry point the UI uses to reach data. With a cloud config the Firebase backend
 * (accounts, coaches and trainees) is loaded lazily, so the local build stays small;
 * otherwise everything stays in this browser.
 */
export function startSession(onChange: (s: Session) => void): () => void {
  if (!cloudConfig) {
    onChange({ kind: "local", store: localStore, extras: localStore });
    return () => {};
  }
  let stop: (() => void) | null = null;
  let cancelled = false;
  let ready: (auth: AuthApi) => void = () => {};
  const auth = new Promise<AuthApi>((resolve) => (ready = resolve));
  const report = (s: Session) => {
    if (s.kind === "signedOut") ready(s.auth);
    if (s.kind === "signedOut" || s.kind === "account") prefs.set(SIGNED_IN, s.kind === "account" ? "1" : "0");
    onChange(s);
  };
  // Signed out, or a first visit: show the sign-in form now. Its buttons wait for the account code.
  const last = prefs.get(SIGNED_IN);
  if (last === "0" || (last === null && !prefs.get("introSeen"))) {
    onChange({
      kind: "signedOut",
      auth: {
        signIn: async (...args) => (await auth).signIn(...args),
        signUp: async (...args) => (await auth).signUp(...args),
      },
    });
  }
  import("./cloud/cloudSession")
    .then(({ startCloudSession }) => {
      if (!cancelled) stop = startCloudSession(cloudConfig!, useEmulators, report);
    })
    .catch((e: Error) => onChange({ kind: "error", message: `טעינת החיבור לענן נכשלה: ${e.message}` }));
  return () => {
    cancelled = true;
    stop?.();
  };
}
