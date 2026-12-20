/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_FIREBASE_EMULATOR?: string;
  /** "live", "mock" or unset (off). See src/integrations/garmin/mode.ts. */
  readonly VITE_GARMIN_MODE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
