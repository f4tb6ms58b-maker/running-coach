import { useState } from "react";
import type { CoachModel } from "../../domain/coachModel";
import { encodeWorkoutFit } from "../../domain/fitWorkout";
import { intervalsEvent } from "../../domain/intervalsIcu";
import { addDays } from "../../domain/dates";
import type { TrainingPlan } from "../../domain/types";
import { fitWorkoutName } from "../../domain/workoutText";
import { buildWorkout } from "../../domain/workouts";
import { intervalsKey, sendToIntervals } from "../../ui/intervals";

/** Connect once; then workouts go to intervals.icu, which puts them on Garmin Connect and the watch. */
export function IntervalsCard({ plan, model }: { plan: TrainingPlan; model: CoachModel }) {
  const [key, setKey] = useState(() => intervalsKey.get() ?? "");
  const [saved, setSaved] = useState(() => !!intervalsKey.get());
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const week = plan.runs.filter((r) => r.date >= model.today && r.date < addDays(model.today, 7));

  const sendWeek = async () => {
    setBusy(true);
    const events = week.map((r) => intervalsEvent(r, fitWorkoutName(r), encodeWorkoutFit(buildWorkout(r, model.paces), fitWorkoutName(r), Date.now())));
    const res = await sendToIntervals(events);
    setStatus(res.ok ? `נשלחו ${res.count} אימונים. הם יופיעו ב-Garmin Connect אחרי הסנכרון של intervals.icu.` : res.message);
    setBusy(false);
  };

  return (
    <section className="card stack">
      <h2>שליחה ישירה ל-Garmin (דרך intervals.icu)</h2>
      <p className="muted small">
        Garmin לא מאפשרת לאפליקציות פרטיות לשלוח אימונים ישירות. האתר החינמי intervals.icu כן מחובר ל-Garmin Connect: שולחים אליו, והוא מעביר לשעון.
      </p>
      {saved ? (
        <>
          <p className="small">מחובר ✓ (המפתח שמור רק במכשיר הזה)</p>
          <button type="button" className="primary" onClick={sendWeek} disabled={busy || !week.length}>
            {busy ? "שולח…" : `שליחת ${week.length} האימונים של 7 הימים הקרובים`}
          </button>
          <button type="button" className="danger-link" onClick={() => { intervalsKey.set(null); setKey(""); setSaved(false); }}>ניתוק</button>
        </>
      ) : (
        <>
          <details className="howto">
            <summary>הגדרה חד-פעמית (3 דקות)</summary>
            <ol>
              <li>נרשמים בחינם ב-<bdi dir="ltr">intervals.icu</bdi> ומחברים שם את Garmin Connect.</li>
              <li>ב-intervals.icu: <bdi dir="ltr">Settings → Garmin</bdi> ← מסמנים <bdi dir="ltr">Upload planned workouts</bdi>.</li>
              <li><bdi dir="ltr">Settings → Developer Settings</bdi> ← מעתיקים את ה-<bdi dir="ltr">API Key</bdi> ומדביקים כאן.</li>
            </ol>
          </details>
          <label className="field">
            <span className="field-label">מפתח API של intervals.icu</span>
            <input dir="ltr" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
          </label>
          <button type="button" disabled={!key.trim()} onClick={() => { intervalsKey.set(key); setSaved(true); setStatus(null); }}>שמירה במכשיר הזה</button>
        </>
      )}
      {status && <p className="small" role="status">{status}</p>}
    </section>
  );
}
