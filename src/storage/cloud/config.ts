import type { FirebaseOptions } from "firebase/app";

/**
 * Firebase web config, from build-time env vars (see README). These values are
 * public by design: access is controlled by firestore.rules, not by hiding them.
 */
const env = import.meta.env;

export const cloudConfig: FirebaseOptions | null = env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID
  ? {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || `${env.VITE_FIREBASE_PROJECT_ID}.firebaseapp.com`,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    }
  : null;

/** Point at the local Firebase emulators (development and tests only). */
export const useEmulators = env.VITE_FIREBASE_EMULATOR === "true";
