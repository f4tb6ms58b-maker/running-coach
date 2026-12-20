import type { Stress } from "../../domain/stress";
import { formatDuration, formatPace, paceSecPerKm } from "../../domain/pace";
import { type PaceRange, classifyPace } from "../../domain/trainingPaces";
import { runFeedback } from "../../domain/runFeedback";
import type { CompletedRun, PlannedRun } from "../../domain/types";
import { InfoTip } from "../../ui/InfoTip";
import { FEEL_LABEL, PACE_VERDICT_LABEL } from "../../ui/labels";
import { StatTile } from "../../ui/StatTile";

interface Props {
  run: CompletedRun;
  stress: Stress | undefined;
  target?: PaceRange;
  planned?: PlannedRun;
  today: string;
  onDelete: () => void;
}

/** What was actually run, against the target pace when there was one. */
export function RunResult({ run, stress, target, planned, today, onDelete }: Props) {
  const pace = paceSecPerKm(run.distanceKm, run.durationSec);
  const verdict = target ? classifyPace(pace, target) : undefined;
  const feedback = runFeedback(run, planned, target, today);
  return (
    <section className="stack">
      <h3>ביצוע</h3>
      <div className={`feedback feedback-${feedback.tone}`} role="status">
        <strong>{feedback.headline}</strong>
        {feedback.tip && <p>{feedback.tip}</p>}
      </div>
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
      {(run.feel || run.notes) && (
        <p className="muted">{run.feel && FEEL_LABEL[run.feel]}{run.feel && run.notes && " · "}{run.notes}</p>
      )}
      <button type="button" className="danger-link" onClick={onDelete}>מחיקת התיעוד</button>
    </section>
  );
}
