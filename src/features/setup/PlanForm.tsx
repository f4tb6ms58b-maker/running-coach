import { useState } from "react";
import type { PlanSettings, RunType } from "../../domain/types";
import { MAX_RUNS_PER_WEEK, MIN_RUNS_PER_WEEK, defaultWeeklyTypes } from "../../domain/weeklyTypes";
import { Field } from "../../ui/Field";
import { GOAL_OPTIONS, RUN_TYPES, RUN_TYPE_LABEL, todayIso } from "../../ui/labels";
import { type PlanFormState, planInitial, toSettings, validatePlan } from "./planFormState";

interface Props {
  settings?: PlanSettings | null;
  onSubmit: (settings: PlanSettings) => Promise<void> | void;
  onCancel?: () => void;
}

const RUN_COUNTS = Array.from({ length: MAX_RUNS_PER_WEEK - MIN_RUNS_PER_WEEK + 1 }, (_, i) => MIN_RUNS_PER_WEEK + i);

/** Goal and weekly structure of the plan. */
export function PlanForm({ settings, onSubmit, onCancel }: Props) {
  const [s, setS] = useState<PlanFormState>(() => planInitial(todayIso(), settings));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof PlanFormState>(key: K, value: PlanFormState[K]) => setS((p) => ({ ...p, [key]: value }));
  const setRunType = (i: number, type: RunType) => set("weeklyTypes", s.weeklyTypes.map((t, j) => (j === i ? type : t)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validatePlan(s);
    setError(err);
    if (err) return;
    setBusy(true);
    try {
      await onSubmit(toSettings(s));
    } catch (e) {
      setError(e instanceof Error ? e.message : "השמירה נכשלה");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card stack setup-form" onSubmit={submit} noValidate>
      <h2>מטרה</h2>
      <div className="segmented">
        {GOAL_OPTIONS.map((g) => (
          <button type="button" key={g.km} className={s.goalDistanceKm === g.km ? "active" : ""} aria-pressed={s.goalDistanceKm === g.km} onClick={() => set("goalDistanceKm", g.km)}>
            {g.label}
          </button>
        ))}
      </div>
      <div className="grid-3">
        <Field label="זמן יעד (דקות)" hint="אופציונלי">
          <input id="plan-goal-time" type="number" inputMode="decimal" value={s.goalTimeMin} onChange={(e) => set("goalTimeMin", e.target.value)} />
        </Field>
        <Field label="מספר שבועות">
          <input id="plan-weeks" type="number" inputMode="numeric" min={1} max={52} value={s.weeks} onChange={(e) => set("weeks", e.target.value)} />
        </Field>
        <Field label="תאריך התחלה">
          <input id="plan-start" type="date" value={s.startDate} onChange={(e) => set("startDate", e.target.value)} />
        </Field>
      </div>
      <h2>אימונים בשבוע</h2>
      <div className="segmented">
        {RUN_COUNTS.map((n) => (
          <button type="button" key={n} className={s.weeklyTypes.length === n ? "active" : ""} aria-pressed={s.weeklyTypes.length === n} onClick={() => set("weeklyTypes", defaultWeeklyTypes(n))}>
            {n}
          </button>
        ))}
      </div>
      <ol className="run-types">
        {s.weeklyTypes.map((type, i) => (
          <li key={i}>
            <span>אימון {i + 1}</span>
            <select id={`plan-type-${i}`} value={type} onChange={(e) => setRunType(i, e.target.value as RunType)}>
              {RUN_TYPES.map((t) => <option key={t} value={t}>{RUN_TYPE_LABEL[t]}</option>)}
            </select>
          </li>
        ))}
      </ol>
      <p className="muted small">
        <strong>התאוששות</strong>: ריצה קלה ונינוחה. <strong>ארוכה</strong>: הריצה הארוכה של השבוע, בקצב קל.
        <strong> איכות</strong>: האימון הקשה, ומשתנה משבוע לשבוע לפי שלב ההכנה: בהתחלה האצות, פארטלק ועליות;
        אחר כך טמפו, קרוז, 1000/800 ופירמידה; לקראת המרוץ עבודה בקצב היעד; ובשבוע האחרון אימון קצר לחידוד.
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={busy}>{busy ? "בונה…" : settings ? "בנייה מחדש של התוכנית" : "בניית תוכנית"}</button>
        {onCancel && <button type="button" onClick={onCancel}>ביטול</button>}
      </div>
    </form>
  );
}
