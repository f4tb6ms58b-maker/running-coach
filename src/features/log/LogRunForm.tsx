import { useState } from "react";
import { formatDuration, formatPace, maskDuration, paceSecPerKm, parseDuration } from "../../domain/pace";
import { SESSION_INFO } from "../../domain/qualitySessions";
import { type TrainingPaces, targetPace } from "../../domain/trainingPaces";
import type { CompletedRun, Feel, PlannedRun } from "../../domain/types";
import { Field } from "../../ui/Field";
import { FEEL_LABEL, runTitle } from "../../ui/labels";
import { useUnsaved } from "../../ui/unsaved";
import { PaceRangeText } from "../../ui/PaceRangeText";

interface Props {
  /** The planned run being logged; leave out for a free run. */
  planned?: PlannedRun;
  /** A logged run being corrected. */
  run?: CompletedRun;
  date: string;
  paces: TrainingPaces;
  /** The planned run's expected time; with it the run can be marked done without a distance or time. */
  expectedSec?: number;
  /** A free run: finds the planned workout it probably is, to offer linking them. */
  findPlanned?: (date: string, distanceKm: number) => PlannedRun | undefined;
  onSave: (run: Omit<CompletedRun, "id">) => void;
}

/** Seconds per km outside this range are a typing mistake: faster than any world record, or slower than a stroll. */
const MIN_PACE = 120;
const MAX_PACE = 1800;

const FEELS: Feel[] = [1, 2, 3, 4, 5];

export function LogRunForm({ planned, run, date: initialDate, paces, expectedSec, findPlanned, onSave }: Props) {
  const [date, setDate] = useState(initialDate);
  const initialDistance = run ? String(run.distanceKm) : planned ? String(planned.distanceKm) : "";
  const initialDuration = run && !run.unmeasured ? formatDuration(run.durationSec) : "";
  const [distance, setDistance] = useState(initialDistance);
  const [duration, setDuration] = useState(initialDuration);
  const [feel, setFeel] = useState<Feel | undefined>(run?.feel);
  const [notes, setNotes] = useState(run?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const canSkipNumbers = planned !== undefined && expectedSec !== undefined && expectedSec > 0;
  const [unmeasured, setUnmeasured] = useState(!!run?.unmeasured);
  const noNumbers = canSkipNumbers && unmeasured;

  const km = Number(distance);
  const match = planned ? undefined : findPlanned?.(date, km || 0);
  const [linkMatch, setLinkMatch] = useState(true);
  const sec = parseDuration(duration);
  const pace = km > 0 && sec ? formatPace(paceSecPerKm(km, sec)) : null;

  useUnsaved(date !== initialDate || distance !== initialDistance || duration !== initialDuration || notes !== (run?.notes ?? "") || feel !== run?.feel || unmeasured !== !!run?.unmeasured);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (noNumbers && planned && expectedSec) {
      setError(null);
      return onSave({ plannedRunId: planned.id, date, distanceKm: planned.distanceKm, durationSec: Math.round(expectedSec), unmeasured: true, feel, notes: notes.trim() || undefined });
    }
    if (!(km > 0)) return setError("יש להזין מרחק");
    if (km > 250) return setError('מרחק עד 250 ק"מ');
    if (!sec) return setError("זמן בפורמט דקות:שניות או שעות:דקות:שניות");
    if (sec > 100 * 3600) return setError("זמן עד 100 שעות");
    const secPerKm = paceSecPerKm(km, sec);
    if (secPerKm < MIN_PACE || secPerKm > MAX_PACE) return setError(`יוצא קצב של ${formatPace(secPerKm)} דק' לק"מ. כדאי לבדוק את המרחק והזמן`);
    setError(null);
    onSave({ plannedRunId: planned?.id ?? (linkMatch ? match?.id : undefined), date, distanceKm: km, durationSec: sec, feel, notes: notes.trim() || undefined });
  };

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <h3>{run ? "תיקון התיעוד" : "תיעוד"}</h3>
      {canSkipNumbers && (
        <label className="check">
          <input type="checkbox" checked={unmeasured} onChange={(e) => { setUnmeasured(e.target.checked); setError(null); }} />
          ביצעתי, בלי מרחק וזמן
        </label>
      )}
      {planned && !noNumbers && (
        <p className="muted small">
          {planned.type === "quality" && planned.session
            ? <>קצב החלקים המהירים: <PaceRangeText range={paces.zones[SESSION_INFO[planned.session].zone]} /> דק'/ק"מ. רשום את המרחק והזמן של כל האימון, כולל חימום ושחרור.</>
            : targetPace(planned, paces)
            ? <>יעד ל{runTitle(planned)}: <PaceRangeText range={targetPace(planned, paces)!} /> דק'/ק"מ</>
            : <>רוב הריצה בקצב <PaceRangeText range={paces.zones.long} />, והחלק המהיר בקצב <PaceRangeText range={planned.longStyle === "race-blocks" ? paces.zones.race : paces.zones.marathon} /> דק'/ק"מ. רשום את המרחק והזמן של כל הריצה.</>}
        </p>
      )}
      <div className="grid-3">
        <Field label="תאריך">
          <input id="log-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {!noNumbers && <>
        <Field label='מרחק (ק"מ)'>
          <input id="log-distance" type="number" inputMode="decimal" step="0.1" value={distance} onChange={(e) => setDistance(e.target.value)} />
        </Field>
        <Field label="זמן" hint={pace ? `קצב ${pace} דק'/ק"מ` : "למשל 32:15"}>
          <input id="log-duration" inputMode="numeric" dir="ltr" placeholder="mm:ss" value={duration} onChange={(e) => setDuration(maskDuration(e.target.value))} />
        </Field>
        </>}
      </div>
      {match && (
        <label className="check notice">
          <input id="log-link" type="checkbox" checked={linkMatch} onChange={(e) => setLinkMatch(e.target.checked)} />
          <span>זה האימון שתוכנן ליום הזה: {runTitle(match)}, {match.distanceKm} ק"מ</span>
        </label>
      )}
      <Field label="איך הרגיש?" group hint={feel ? FEEL_LABEL[feel] : undefined}>
        <div className="segmented feel">
          {FEELS.map((f) => (
            <button type="button" key={f} className={feel === f ? "active" : ""} onClick={() => setFeel(feel === f ? undefined : f)} aria-label={FEEL_LABEL[f]} aria-pressed={feel === f}>
              {FEEL_LABEL[f].split(" ")[0]}
            </button>
          ))}
        </div>
      </Field>
      <Field label="הערות">
        <input id="log-notes" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="מסלול, מזג אוויר, כאבים…" />
      </Field>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="primary">{noNumbers ? "סימון כבוצע" : run ? "שמירת התיקון" : "שמירת ריצה"}</button>
    </form>
  );
}
