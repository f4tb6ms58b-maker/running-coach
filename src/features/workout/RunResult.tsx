import { useState } from "react";
import type { Stress } from "../../domain/stress";
import { formatDuration, formatPace, paceSecPerKm } from "../../domain/pace";
import { type PaceRange, classifyPace } from "../../domain/trainingPaces";
import { runFeedback } from "../../domain/runFeedback";
import type { CompletedRun, PlannedRun } from "../../domain/types";
import { InfoTip } from "../../ui/InfoTip";
import { FEEL_LABEL, PACE_VERDICT_LABEL, formatDate, runTitle } from "../../ui/labels";
import { StatTile } from "../../ui/StatTile";

interface Props {
  run: CompletedRun;
  stress: Stress | undefined;
  target?: PaceRange;
  planned?: PlannedRun;
  today: string;
  /** A free run: planned workouts it could be linked to. */
  candidates?: PlannedRun[];
  /** Link to a planned workout, or unlink (null). */
  onLink?: (plannedRunId: string | null) => void;
  /** Correct the date, distance, time, feel or notes. */
  onEdit: () => void;
  onDelete: () => void;
}

/** Signed difference, e.g. "+0.4" or "−1.2" (the minus sign reads right in RTL). */
const diff = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(Math.round(n * 10) / 10)}`;

/** What was actually run, against the target pace when there was one. */
export function RunResult({ run, stress, target, planned, today, candidates, onLink, onEdit, onDelete }: Props) {
  const pace = paceSecPerKm(run.distanceKm, run.durationSec);
  const verdict = target ? classifyPace(pace, target) : undefined;
  const feedback = runFeedback(run, planned, target, today);
  const [linkTo, setLinkTo] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const m = run.metrics;
  return (
    <section className="stack">
      <div className="row-between">
        <h3>ביצוע</h3>
        {run.source?.startsWith("garmin:") && <span className="badge badge-garmin">⌚ Garmin</span>}
      </div>
      <div className={`feedback feedback-${feedback.tone}`} role="status">
        <strong>{feedback.headline}</strong>
        {feedback.tip && <p>{feedback.tip}</p>}
      </div>
      {run.unmeasured ? (
        <div className="stats">
          <StatTile label="מרחק" value={`${run.distanceKm} ק"מ`} sub="לפי התוכנית" />
          <StatTile label={<>עומס <InfoTip term="load" /></>} value={Math.round(stress?.tss ?? 0)} sub="משוער" />
        </div>
      ) : (<>
      <div className="stats">
        <StatTile label="מרחק" value={`${run.distanceKm} ק"מ`} />
        <StatTile label="זמן" value={<bdi dir="ltr">{formatDuration(run.durationSec)}</bdi>} />
        <StatTile
          label="קצב"
          value={<bdi dir="ltr">{formatPace(pace)}</bdi>}
          sub={verdict && <span className={`badge badge-${verdict}`}>{PACE_VERDICT_LABEL[verdict]}</span>}
        />
        <StatTile label={<>עומס <InfoTip term="load" /></>} value={Math.round(stress?.tss ?? 0)} sub={stress && <>עצימות {stress.intensityFactor.toFixed(2)} <InfoTip term="intensity" /></>} />
      </div>
      {planned && (
        <p className="small">
          מתוכנן {planned.distanceKm} ק"מ · בפועל {run.distanceKm} ק"מ (<bdi dir="ltr">{diff(run.distanceKm - planned.distanceKm)}</bdi>)
          {target && <> · קצב יעד <bdi dir="ltr">{formatPace(target.fastSecPerKm)}–{formatPace(target.slowSecPerKm)}</bdi></>}
        </p>
      )}
      </>)}
      {m && (m.avgHr || m.elevationGainM !== undefined || m.calories) && (
        <div className="stats">
          {m.avgHr && <StatTile label="דופק ממוצע" value={m.avgHr} sub={m.maxHr ? `מקסימום ${m.maxHr}` : undefined} />}
          {m.elevationGainM !== undefined && <StatTile label="טיפוס" value={`${m.elevationGainM} מ'`} />}
          {m.calories !== undefined && <StatTile label="קלוריות" value={m.calories} />}
        </div>
      )}
      {(run.feel || run.notes) && (
        <p className="muted">{run.feel && FEEL_LABEL[run.feel]}{run.feel && run.notes && " · "}{run.notes}</p>
      )}
      {/* Unlinked, a run marked done without numbers would be a free run made of the plan's figures. */}
      {onLink && planned && !run.unmeasured && (
        <button type="button" className="link" onClick={() => onLink(null)}>זו לא הריצה של האימון הזה (ניתוק)</button>
      )}
      {onLink && !planned && candidates && candidates.length > 0 && (
        <div className="row">
          <select aria-label="שיוך לאימון מתוכנן" value={linkTo} onChange={(e) => setLinkTo(e.target.value)}>
            <option value="">שיוך לאימון מהתוכנית…</option>
            {candidates.map((c) => <option key={c.id} value={c.id}>{formatDate(c.date)} · {runTitle(c)} · {c.distanceKm} ק"מ</option>)}
          </select>
          <button type="button" disabled={!linkTo} onClick={() => onLink(linkTo)}>שיוך</button>
        </div>
      )}
      <button type="button" onClick={onEdit}>תיקון התיעוד</button>
      {confirmDelete ? (
        <div className="row">
          <button type="button" className="danger" onClick={onDelete}>כן, למחוק את התיעוד</button>
          <button type="button" onClick={() => setConfirmDelete(false)}>ביטול</button>
        </div>
      ) : (
        <button type="button" className="danger-link" onClick={() => setConfirmDelete(true)}>מחיקת התיעוד</button>
      )}
    </section>
  );
}
