import { cloudConfig, useEmulators } from "./cloud/config";
import { localStore } from "./storage";
import type { Session } from "./types";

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
  import("./cloud/cloudSession")
    .then(({ startCloudSession }) => {
      if (!cancelled) stop = startCloudSession(cloudConfig!, useEmulators, onChange);
    })
    .catch((e: Error) => onChange({ kind: "error", message: `טעינת החיבור לענן נכשלה: ${e.message}` }));
  return () => {
    cancelled = true;
    stop?.();
  };
}
