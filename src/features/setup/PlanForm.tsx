import { useState } from "react";
import { formatDuration, formatPace, maskDuration, parseDuration } from "../../domain/pace";
import { predictRaceTimeSec } from "../../domain/raceProjection";
import type { PlanSettings, RunType } from "../../domain/types";
import { MAX_RANGE_SPREAD_KM } from "../../domain/weeklyVolume";
import { MAX_RUNS_PER_WEEK, MIN_RUNS_PER_WEEK, defaultWeeklyTypes } from "../../domain/weeklyTypes";
import { Field } from "../../ui/Field";
import { GOAL_OPTIONS, RUN_TYPES, RUN_TYPE_LABEL, formatDate, todayIso } from "../../ui/labels";
import { type PlanFormState, goalKm, planEndDate, planInitial, planWeeks, raceCountdown, toSettings, validatePlan } from "./planFormState";

interface Props {
  settings?: PlanSettings | null;
  /** Weekly km before the plan, to suggest a range for a first plan. */
  currentWeeklyKm?: number;
  /** Current fitness, to show the time it predicts for the goal. */
  vdot?: number;
  onSubmit: (settings: PlanSettings) => Promise<void> | void;
  onCancel?: () => void;
}

const RUN_COUNTS = Array.from({ length: MAX_RUNS_PER_WEEK - MIN_RUNS_PER_WEEK + 1 }, (_, i) => MIN_RUNS_PER_WEEK + i);

/** Goal and weekly structure of the plan. */
export function PlanForm({ settings, currentWeeklyKm, vdot, onSubmit, onCancel }: Props) {
  const today = todayIso();
  const [s, setS] = useState<PlanFormState>(() => planInitial(today, settings, currentWeeklyKm));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof PlanFormState>(key: K, value: PlanFormState[K]) => setS((p) => ({ ...p, [key]: value }));
  const setRunType = (i: number, type: RunType) => set("weeklyTypes", s.weeklyTypes.map((t, j) => (j === i ? type : t)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validatePlan(s, today);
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
      <h2 id="plan-goal-h">מטרה</h2>
      <div className="segmented" role="group" aria-labelledby="plan-goal-h">
        {GOAL_OPTIONS.map((g) => (
          <button type="button" key={g.km} className={!s.goalCustom && s.goalDistanceKm === g.km ? "active" : ""} aria-pressed={!s.goalCustom && s.goalDistanceKm === g.km} onClick={() => setS((p) => ({ ...p, goalCustom: false, goalDistanceKm: g.km }))}>
            {g.label}
          </button>
        ))}
        <button type="button" className={s.goalCustom ? "active" : ""} aria-pressed={s.goalCustom} onClick={() => set("goalCustom", true)}>אחר</button>
      </div>
      <div className="grid-2">
        {s.goalCustom && (
          <Field label='מרחק המטרה (ק"מ)'>
            <input id="plan-goal-km" type="number" inputMode="decimal" min={1} max={250} step="0.1" value={s.goalKmText} onChange={(e) => set("goalKmText", e.target.value)} placeholder="15" />
          </Field>
        )}
        <Field label="זמן יעד (לא חובה)" hint={goalHint(s, vdot)}>
          <input id="plan-goal-time" inputMode="numeric" dir="ltr" value={s.goalTime} onChange={(e) => set("goalTime", maskDuration(e.target.value))} placeholder="52:30" />
        </Field>
      </div>

      <label className="check">
        <input id="plan-has-race" type="checkbox" checked={s.hasRace} onChange={(e) => set("hasRace", e.target.checked)} />
        יש לי מרוץ מסוים
      </label>
      {s.hasRace && (
        <div className="grid-2">
          <Field label="שם המרוץ">
            <input id="plan-race-name" value={s.raceName} maxLength={60} onChange={(e) => set("raceName", e.target.value)} placeholder="למשל: מרתון תל אביב" />
          </Field>
          <Field label="תאריך המרוץ">
            <input id="plan-race-date" type="date" min={today} value={s.raceDate} onChange={(e) => set("raceDate", e.target.value)} />
          </Field>
        </div>
      )}
      {s.hasRace && raceCountdown(today, s.raceDate) && (
        <p className="notice" id="plan-countdown">
          עד {s.raceName.trim() || "המרוץ"}: <strong>{raceCountdown(today, s.raceDate)}</strong>. התוכנית: {planWeeks(s)} שבועות, והיא מסתיימת ביום המרוץ.
        </p>
      )}
      <div className="grid-2">
        <Field label="תאריך התחלה">
          <input id="plan-start" type="date" value={s.startDate} onChange={(e) => set("startDate", e.target.value)} />
        </Field>
        {s.hasRace ? (
          <Field label="מספר שבועות" hint="לפי תאריך המרוץ">
            <input id="plan-weeks" type="number" value={planWeeks(s) || ""} readOnly disabled />
          </Field>
        ) : (
          <Field label="מספר שבועות" hint={planEndDate(s) ? `עד ${formatDate(planEndDate(s)!)}` : undefined}>
            <input id="plan-weeks" type="number" inputMode="numeric" min={1} max={52} value={s.weeks} onChange={(e) => set("weeks", e.target.value)} />
          </Field>
        )}
      </div>

      <h2>נפח שבועי</h2>
      <div className="grid-2">
        <Field label='מ- (ק"מ בשבוע)'>
          <input id="plan-km-min" type="number" inputMode="decimal" min={5} max={250} value={s.weeklyKmMin} onChange={(e) => setS((p) => ({ ...p, weeklyKmMin: e.target.value, weeklyKmMax: p.weeklyKmMax || (e.target.value ? String(Number(e.target.value) + MAX_RANGE_SPREAD_KM) : "") }))} placeholder="30" />
        </Field>
        <Field label='עד (ק"מ בשבוע)'>
          <input id="plan-km-max" type="number" inputMode="decimal" min={5} max={250} value={s.weeklyKmMax} onChange={(e) => set("weeklyKmMax", e.target.value)} placeholder="35" />
        </Field>
      </div>
      <p className="muted small">מתחילים בתחתית הטווח ועולים בהדרגה. עד {MAX_RANGE_SPREAD_KM} ק"מ הפרש.</p>
      <details className="howto">
        <summary>איך הנפח משתנה לאורך התוכנית?</summary>
        <ul className="muted small">
          <li>כל שבוע רביעי קל יותר (למתחילים ולבני 50 ומעלה: כל שבוע שלישי).</li>
          <li>השבועות לפני המרוץ (טייפר) מתחת לטווח בכוונה.</li>
          <li>כשהכושר עולה או שהמטרה משתנה, מעדכנים כאן את הטווח. השבועות שכבר עברו נשארים כמו שהם.</li>
        </ul>
      </details>

      <h2 id="plan-count-h">אימונים בשבוע</h2>
      <div className="segmented" role="group" aria-labelledby="plan-count-h">
        {RUN_COUNTS.map((n) => (
          <button type="button" key={n} className={s.weeklyTypes.length === n ? "active" : ""} aria-pressed={s.weeklyTypes.length === n} onClick={() => set("weeklyTypes", defaultWeeklyTypes(n))}>
            {n}
          </button>
        ))}
      </div>
      <p className="week-mix">השבוע שלך: <strong>{s.weeklyTypes.map((t) => RUN_TYPE_LABEL[t]).join(" · ")}</strong></p>
      <details className="howto">
        <summary>שינוי סוגי האימונים</summary>
        <ol className="run-types">
        {s.weeklyTypes.map((type, i) => (
          <li key={i}>
            <span>אימון {i + 1}</span>
            <select id={`plan-type-${i}`} aria-label={`אימון ${i + 1}`} value={type} onChange={(e) => setRunType(i, e.target.value as RunType)}>
              {RUN_TYPES.map((t) => <option key={t} value={t}>{RUN_TYPE_LABEL[t]}</option>)}
            </select>
          </li>
        ))}
        </ol>
      </details>
      <details className="howto">
        <summary>מה ההבדל בין הסוגים?</summary>
        <ul className="muted small">
          <li><strong>התאוששות</strong>: ריצה קלה ונינוחה.</li>
          <li><strong>ארוכה</strong>: הריצה הארוכה של השבוע. מתארכת בהדרגה, ומשתנה: קלה, עם סיום מהיר, עם קטע יציב, ולקראת חצי מרתון ומרתון גם קטעים בקצב המרוץ.</li>
          <li><strong>איכות</strong>: האימון הקשה, לפי שלב ההכנה. בהתחלה האצות, פארטלק ועליות; אחר כך טמפו, קרוז, 1000/800 ופירמידה; לקראת המרוץ עבודה בקצב היעד; ובשבוע האחרון אימון קצר לחידוד.</li>
        </ul>
      </details>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={busy}>{busy ? "בונה…" : settings ? "עדכון התוכנית" : "בניית תוכנית"}</button>
        {onCancel && <button type="button" onClick={onCancel}>ביטול</button>}
      </div>
    </form>
  );
}

/** Under the target time: what current fitness predicts, and the goal's pace. */
function goalHint(s: PlanFormState, vdot?: number): string | undefined {
  const km = goalKm(s);
  if (!(km >= 1)) return undefined;
  const parts: string[] = [];
  const sec = s.goalTime.trim() ? parseDuration(s.goalTime) : null;
  if (sec) parts.push(`קצב ${formatPace(sec / km)} לק"מ`);
  if (vdot) parts.push(`לפי הכושר היום: ${formatDuration(predictRaceTimeSec(vdot, km))}`);
  return parts.join(" · ") || undefined;
}
