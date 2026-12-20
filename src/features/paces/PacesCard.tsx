import { formatDuration, formatPace } from "../../domain/pace";
import { InfoTip } from "../../ui/InfoTip";
import { assessGoal, predictRaceTimeSec } from "../../domain/raceProjection";
import type { TrainingPaces } from "../../domain/trainingPaces";
import type { PaceZone } from "../../domain/qualitySessions";
import type { PlanSettings } from "../../domain/types";
import { CAUTION_LABEL, GOAL_VERDICT_LABEL, goalLabel } from "../../ui/labels";
import { PaceRangeText } from "../../ui/PaceRangeText";

/** Each zone: its name and where it is used. The class picks the colour of the run type it belongs to. */
const ZONES: { zone: PaceZone; label: string; use: string; cls: string }[] = [
  { zone: "easy", label: "קל", use: "ריצות התאוששות", cls: "type-recovery" },
  { zone: "long", label: "ארוך", use: "הריצה הארוכה", cls: "type-long" },
  { zone: "marathon", label: "מרתון", use: "ריצה מדורגת", cls: "type-quality" },
  { zone: "threshold", label: "סף", use: "טמפו, קרוז, פארטלק", cls: "type-quality" },
  { zone: "interval", label: "אינטרוולים", use: "1000, 800, פירמידה, עליות", cls: "type-quality" },
  { zone: "repetition", label: "מהירות", use: "400 מהירים, האצות", cls: "type-quality" },
  { zone: "race", label: "קצב מרוץ", use: "", cls: "type-quality" },
];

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
        {ZONES.map(({ zone, label, use, cls }) => (
          <li key={zone} className={cls}>
            <span>
              {label}
              <small className="muted"> · {zone === "race" ? goalLabel(settings.goalDistanceKm) : use}</small>
            </span>
            <strong><PaceRangeText range={paces.zones[zone]} /></strong>
          </li>
        ))}
      </ul>
      <p className="muted small">
        {paces.source === "run"
          ? <>לפי הריצה שהוזנה (שווה ערך ל-5 ק"מ ב-<bdi dir="ltr">{formatDuration(paces.fiveKSec)}</bdi>). מתעדכן אוטומטית מריצות שמתועדות או מיובאות מהשעון.</>
          : paces.source === "fiveK"
          ? <>לפי 5 ק"מ ב-<bdi dir="ltr">{formatDuration(paces.fiveKSec)}</bdi>.</>
          : paces.source === "runs"
          ? <>מעודכן לפי ריצות אחרונות (שווה ערך ל-5 ק"מ ב-<bdi dir="ltr">{formatDuration(paces.fiveKSec)}</bdi>).</>
          : <>אין עדיין ריצה מדודה, אז הקצבים לפי הערכה (<bdi dir="ltr">{formatDuration(paces.fiveKSec)}</bdi>) מניסיון, גיל ומשקל. כדאי להזין ריצה אחרונה (מרחק וזמן) או לייבא ריצות מהשעון.</>}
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
