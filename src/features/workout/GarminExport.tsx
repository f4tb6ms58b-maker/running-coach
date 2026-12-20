import { useState } from "react";
import { encodeWorkoutFit } from "../../domain/fitWorkout";
import type { PlannedRun } from "../../domain/types";
import type { GarminProvider } from "../../integrations/garmin/types";
import type { AthleteActions } from "../../state/useAthleteData";
import { SendToGarmin } from "../garmin/SendToGarmin";
import { intervalsEvent } from "../../domain/intervalsIcu";
import { fitWorkoutName, workoutFileName, workoutText } from "../../domain/workoutText";
import type { Workout } from "../../domain/workouts";
import { copyText } from "../../ui/clipboard";
import { saveFile } from "../../ui/download";
import { intervalsKey, sendToIntervals } from "../../ui/intervals";
import { runTitle, formatDate } from "../../ui/labels";

interface Props {
  run: PlannedRun;
  workout: Workout;
  /** Direct connection to Garmin, when the build has it and the athlete connected. */
  garmin?: GarminProvider;
  actions: AthleteActions;
}

/** Send a planned workout to a Garmin watch (directly, as a FIT file, or via intervals.icu) or copy it as text. */
export function GarminExport({ run, workout, garmin, actions }: Props) {
  const [status, setStatus] = useState<string | null>(null);
  const [fallback, setFallback] = useState<string | null>(null);
  const title = `${runTitle(run)} · ${run.distanceKm} ק"מ · ${formatDate(run.date)}`;

  const download = async () => {
    const name = fitWorkoutName(run);
    const result = await saveFile(workoutFileName(run.date, run.type), encodeWorkoutFit(workout, name, Date.now()), "application/octet-stream");
    setStatus(
      result === "saved"
        ? "הקובץ ירד. עכשיו מעלים אותו ל-Garmin Connect (הוראות למטה)."
        : "בתצוגה המקדימה ב-claude.ai אי אפשר להוריד קבצי שעון. באתר עצמו ההורדה עובדת. בינתיים אפשר להעתיק את האימון.",
    );
  };

  const send = async () => {
    const name = fitWorkoutName(run);
    setStatus("שולח…");
    const res = await sendToIntervals([intervalsEvent(run, name, encodeWorkoutFit(workout, name, Date.now()))]);
    setStatus(res.ok ? "נשלח ל-intervals.icu. הוא יופיע ב-Garmin Connect ובשעון אחרי הסנכרון." : res.message);
  };

  const copy = async () => {
    const text = workoutText(title, workout);
    const ok = await copyText(text);
    setFallback(ok ? null : text);
    setStatus(ok ? "האימון הועתק. אפשר להדביק אותו בוואטסאפ או להקליד אותו ב-Garmin Connect." : "סמנו והעתיקו את הטקסט:");
  };

  return (
    <section className="garmin stack">
      <h3>לשעון</h3>
      {garmin && <SendToGarmin run={run} garmin={garmin} actions={actions} />}
      <div className="row">
        <button type="button" onClick={download}>הורדה לגרמין (‎.fit)</button>
        <button type="button" onClick={copy}>העתקת האימון</button>
        {intervalsKey.get() && <button type="button" onClick={send}>שליחה ל-Garmin (intervals.icu)</button>}
      </div>
      {status && <p className="small" role="status">{status}</p>}
      {fallback && <textarea readOnly rows={5} value={fallback} onFocus={(e) => e.currentTarget.select()} aria-label="טקסט האימון" />}
      <details className="howto">
        <summary>איך מכניסים לשעון?</summary>
        <ol>
          <li>באתר <bdi dir="ltr">connect.garmin.com</bdi> (במחשב או בדפדפן בטלפון, לא באפליקציה): אימון ותכנון ← אימונים ← ייבוא (<bdi dir="ltr">Training &amp; Planning › Workouts › Import</bdi>), ובוחרים את הקובץ.</li>
          <li>פותחים את האימון שיובא ולוחצים "שליחה למכשיר" (<bdi dir="ltr">Send to Device</bdi>), ואז מסנכרנים את השעון.</li>
          <li>דרך נוספת: מחברים את השעון למחשב בכבל ומעתיקים את הקובץ לתיקייה <bdi dir="ltr">Garmin/NewFiles</bdi>.</li>
        </ol>
        <p className="muted small">אפליקציית Garmin Connect בטלפון לא יודעת לייבא קבצי אימון. בשעון, האימון מופיע תחת אימונים, עם יעד קצב לכל שלב.</p>
      </details>
    </section>
  );
}
