import { useState } from "react";
import type { PlannedRun } from "../../domain/types";
import type { GarminProvider } from "../../integrations/garmin/types";
import type { AthleteActions } from "../../state/useAthleteData";
import { useGarmin } from "../../state/useGarmin";
import { exportError, sendState } from "./labels";

interface Props {
  run: PlannedRun;
  garmin: GarminProvider;
  actions: AthleteActions;
}

/** Puts this workout on the Garmin calendar, and shows where it stands there. */
export function SendToGarmin({ run, garmin, actions }: Props) {
  const { connection, exports } = useGarmin(garmin);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const request = actions.garminRequest(run);
  if (!connection || connection.status !== "connected" || !request) return null;

  const exported = exports.get(run.id);
  const state = sending ? "pending" : sendState(exported, request.hash);
  const send = async () => {
    setSending(true);
    setError(null);
    try {
      await garmin.exportWorkout(request);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="stack">
      {state === "synced" ? (
        <p className="ok small" role="status">⌚ האימון בלוח השעון ב-Garmin ✓</p>
      ) : (
        <button type="button" className="primary" onClick={send} disabled={state === "pending"}>
          {state === "pending" ? "שולח ל-Garmin…" : state === "outdated" ? "שליחה מחדש ל-Garmin (האימון השתנה)" : state === "failed" ? "ניסיון חוזר: שליחה ל-Garmin" : "שליחה ל-Garmin"}
        </button>
      )}
      {state === "outdated" && <p className="muted small">בשעון יש עדיין את הגרסה הקודמת של האימון.</p>}
      {state === "failed" && <p className="error small" role="alert">{exportError(exported)}</p>}
      {error && <p className="error small" role="alert">{error}</p>}
    </div>
  );
}
