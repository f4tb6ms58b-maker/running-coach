import { formatDuration, formatPace } from "../../domain/pace";
import { InfoTip } from "../../ui/InfoTip";
import { assessGoal, predictRaceTimeSec } from "../../domain/raceProjection";
import type { TrainingPaces } from "../../domain/trainingPaces";
import type { PlanSettings, RunType } from "../../domain/types";
import { CAUTION_LABEL, GOAL_VERDICT_LABEL, RUN_TYPE_LABEL } from "../../ui/labels";
import { PaceRangeText } from "../../ui/PaceRangeText";

const ORDER: RunType[] = ["recovery", "easy", "long", "tempo", "intervals"];

interface Props {
  paces: TrainingPaces;
  settings: PlanSettings;
}

export function PacesCard({ paces, settings }: Props) {
  const goal = settings.goalTimeMin
    ? assessGoal(predictRaceTimeSec(paces.vdot, settings.goalDistanceKm), settings.goalDistanceKm, settings.goalTimeMin)
    : null;

  return (
    <section className="card stack">
      <div className="row-between">
        <h2>קצבים מומלצים <InfoTip term="paces" /></h2>
        <span className="muted">דק'/ק"מ</span>
      </div>
      <ul className="paces">
        {ORDER.map((type) => (
          <li key={type} className={`type-${type}`}>
            <span>{RUN_TYPE_LABEL[type]}</span>
            <strong><PaceRangeText range={paces.byType[type]} /></strong>
          </li>
        ))}
      </ul>
      <p className="muted small">
        {paces.source === "fiveK"
          ? <>לפי 5 ק"מ ב-<bdi dir="ltr">{formatDuration(paces.fiveKSec)}</bdi>.</>
          : paces.source === "runs"
          ? <>מעודכן לפי ריצות אחרונות (שווה ערך ל-5 ק"מ ב-<bdi dir="ltr">{formatDuration(paces.fiveKSec)}</bdi>).</>
          : <>אין זמן 5 ק"מ, אז הקצבים לפי הערכה (<bdi dir="ltr">{formatDuration(paces.fiveKSec)}</bdi>) מניסיון, גיל ומשקל. כדאי למדוד 5 ק"מ ולעדכן.</>}
        {paces.cautionReasons.length > 0 && (
          <> טווח הריצות הקלות הורחב לכיוון איטי ({paces.cautionReasons.map((r) => CAUTION_LABEL[r]).join(", ")}).</>
        )}
      </p>
      {goal && (
        <p className={`goal goal-${goal.verdict}`}>
          יעד: <bdi dir="ltr">{formatDuration(goal.goalSec)}</bdi> (קצב <bdi dir="ltr">{formatPace(goal.goalPaceSecPerKm)}</bdi>)
          {" · "}צפי: <bdi dir="ltr">{formatDuration(goal.projectedSec)}</bdi>
          <br />
          <strong>{GOAL_VERDICT_LABEL[goal.verdict]}</strong>
        </p>
      )}
    </section>
  );
}
