import type { GarminMode } from "./types";

/**
 * VITE_GARMIN_MODE: "live" (server connected to Garmin), "mock" (simulated, data stays in this
 * browser) or anything else / unset: off, and the app offers watch files instead.
 */
export function garminMode(): GarminMode {
  const m = import.meta.env.VITE_GARMIN_MODE;
  return m === "live" || m === "mock" ? m : "off";
}
