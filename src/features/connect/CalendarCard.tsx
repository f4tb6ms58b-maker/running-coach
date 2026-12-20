import { useState } from "react";
import { planToIcs } from "../../domain/calendarExport";
import type { CoachModel } from "../../domain/coachModel";
import type { TrainingPlan } from "../../domain/types";
import { workoutText } from "../../domain/workoutText";
import { buildWorkout } from "../../domain/workouts";
import { prefs } from "../../storage/storage";
import { saveFile } from "../../ui/download";
import { RUN_TYPE_LABEL } from "../../ui/labels";

const REMIND = [15, 30, 60, 120];

/** Daily reminders without a server: the plan goes into the phone's own calendar, with an alert per workout. */
export function CalendarCard({ plan, model }: { plan: TrainingPlan; model: CoachModel }) {
  const [time, setTime] = useState(() => prefs.get("calTime") ?? "18:00");
  const [remind, setRemind] = useState(() => Number(prefs.get("calRemind") ?? 60));
  const [status, setStatus] = useState<string | null>(null);
  const upcoming = plan.runs.filter((r) => r.date >= model.today);

  const download = async () => {
    prefs.set("calTime", time);
    prefs.set("calRemind", String(remind));
    const now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    const ics = planToIcs(upcoming, "tsaad.app", {
      defaultTime: time || "18:00",
      remindMinutesBefore: remind,
      stamp: now,
      describe: (r) => workoutText(`${RUN_TYPE_LABEL[r.type]} · ${r.distanceKm} ק"מ`, buildWorkout(r, model.paces)),
    });
    const result = await saveFile("tsaad-running-plan.ics", ics, "text/calendar");
    setStatus(
      result === "saved"
        ? "הקובץ ירד. פותחים אותו בטלפון ומאשרים הוספה ליומן."
        : result === "declined"
          ? "ההורדה בוטלה."
          : "אי אפשר להוריד קבצים כאן. באתר עצמו זה עובד.",
    );
  };

  return (
    <section className="card stack">
      <h2>תזכורות ביומן</h2>
      <p className="muted small">כל האימונים הקרובים נכנסים ליומן של הטלפון, עם התראה לפני כל אחד. עובד גם כשהאפליקציה סגורה.</p>
      <div className="grid-2">
        <label className="field">
          <span className="field-label">שעה לאימון בלי שעה</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">תזכורת לפני</span>
          <select value={remind} onChange={(e) => setRemind(Number(e.target.value))}>
            {REMIND.map((m) => <option key={m} value={m}>{m < 60 ? `${m} דקות` : m === 60 ? "שעה" : "שעתיים"}</option>)}
          </select>
        </label>
      </div>
      <button type="button" className="primary" onClick={download} disabled={!upcoming.length}>הוספת {upcoming.length} אימונים ליומן</button>
      {status && <p className="small" role="status">{status}</p>}
      <details className="howto">
        <summary>איך מוסיפים ליומן?</summary>
        <ol>
          <li><strong>iPhone:</strong> פותחים את הקובץ שירד ← "הוסף הכול" ← בוחרים יומן.</li>
          <li><strong>Android:</strong> פותחים את הקובץ עם Google Calendar ← "ייבוא".</li>
          <li>שיניתם את התוכנית? מורידים שוב. ביומנים מסוימים כדאי קודם למחוק את האימונים הישנים כדי שלא יופיעו פעמיים.</li>
        </ol>
      </details>
    </section>
  );
}
