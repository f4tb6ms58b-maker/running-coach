import { useEffect, useState } from "react";
import type { ExportState, GarminConnection, GarminProvider } from "../integrations/garmin/types";

export interface GarminView {
  connection: GarminConnection | null;
  exports: Map<string, ExportState>;
}

/** Live Garmin status and export states, for the provider of the athlete on screen. */
export function useGarmin(garmin: GarminProvider | undefined): GarminView {
  // Kept with the provider it came from, so switching athletes shows nothing stale.
  const [state, setState] = useState<GarminView & { garmin?: GarminProvider }>({ connection: null, exports: new Map() });
  useEffect(() => {
    if (!garmin) return;
    const un1 = garmin.watchConnection((connection) => setState((s) => ({ ...(s.garmin === garmin ? s : { exports: new Map() }), garmin, connection })));
    const un2 = garmin.watchExports((exports) => setState((s) => ({ ...(s.garmin === garmin ? s : { connection: null }), garmin, exports })));
    return () => {
      un1();
      un2();
    };
  }, [garmin]);
  return state.garmin === garmin ? state : { connection: null, exports: new Map() };
}
