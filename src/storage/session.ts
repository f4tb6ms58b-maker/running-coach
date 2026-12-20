import { cloudConfig, useEmulators } from "./cloud/config";
import { localStore, snapshot } from "./storage";
import type { Session } from "./types";

/**
 * The single entry point the UI uses to reach data. With a cloud config the shared
 * Firebase backend is loaded (lazily, so the local build stays small); otherwise
 * everything stays in this browser.
 */
export function startSession(onChange: (s: Session) => void): () => void {
  if (!cloudConfig) {
    onChange({ kind: "local", store: localStore, extras: localStore });
    return () => {};
  }
  let stop: (() => void) | null = null;
  let cancelled = false;
  // Data typed in before the cloud was set up moves into the first shared page.
  const seed = () => {
    const d = snapshot();
    return d.athlete || d.plan || d.completed.length ? d : null;
  };
  import("./cloud/sharedStore")
    .then(({ startSharedSession }) => {
      if (!cancelled) stop = startSharedSession(cloudConfig!, useEmulators, seed, onChange);
    })
    .catch((e: Error) => onChange({ kind: "error", message: `טעינת החיבור לענן נכשלה: ${e.message}` }));
  return () => {
    cancelled = true;
    stop?.();
  };
}
