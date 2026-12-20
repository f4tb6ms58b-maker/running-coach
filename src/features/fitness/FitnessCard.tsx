import type { FitnessEstimate } from "../../domain/fitnessEstimate";
import { InfoTip } from "../../ui/InfoTip";
import { formatDuration, formatPace } from "../../domain/pace";
import type { RacePrediction } from "../../domain/raceProjection";
import { EVIDENCE_LABEL, GOAL_OPTIONS, formatDate } from "../../ui/labels";

interface Props {
  fitness: FitnessEstimate;
  predictions: RacePrediction[];
  goalDistanceKm: number;
}

const raceLabel = (km: number) => GOAL_OPTIONS.find((g) => g.km === km)?.label ?? `${km} ק"מ`;

export function FitnessCard({ fitness, predictions, goalDistanceKm }: Props) {
  const { evidence } = fitness;
  const gainPct = ((fitness.vdot / fitness.baselineVdot - 1) * 100).toFixed(1);
  const anyLowVolume = predictions.some((p) => p.lowVolume);

  return (
    <section className="card stack">
      <div className="row-between">
        <h2>הערכת יכולת <InfoTip term="prediction" /></h2>
        {evidence && <span className="badge badge-inRange">▲ {gainPct}%</span>}
      </div>
      <ul className="predictions">
        {predictions.map((p) => (
          <li key={p.distanceKm} className={p.distanceKm === goalDistanceKm ? "goal-row" : ""}>
            <span>{raceLabel(p.distanceKm)}{p.lowVolume && <span className="warn" title="נפח שבועי נמוך"> *</span>}</span>
            <strong><bdi dir="ltr">{formatDuration(p.timeSec)}</bdi></strong>
            <span className="muted"><bdi dir="ltr">{formatPace(p.paceSecPerKm)}</bdi>/ק"מ</span>
          </li>
        ))}
      </ul>
      <p className="muted small">
        {evidence ? (
          <>
            עודכן אוטומטית לפי {EVIDENCE_LABEL[evidence.method]} ({formatDate(evidence.date)}):{" "}
            {evidence.distanceKm} ק"מ ב-<bdi dir="ltr">{formatDuration(evidence.durationSec)}</bdi>.
          </>
        ) : fitness.baselineSource === "run" ? (
          <>לפי הריצה שהוזנה בפרטים הכלליים. מתעדכן אוטומטית מריצות של 6 השבועות האחרונים.</>
        ) : fitness.baselineSource === "fiveK" ? (
          <>לפי זמן ה-5 ק"מ שהוזן. מתעדכן אוטומטית מריצות של 6 השבועות האחרונים.</>
        ) : (
          <>הערכה לפי ניסיון, גיל ומשקל. תעדו ריצות, ייבאו מהשעון, או הזינו ריצה אחרונה (מרחק וזמן) בפרטים הכלליים.</>
        )}
      </p>
      {anyLowVolume && (
        <p className="muted small">* הנפח השבועי עדיין נמוך למרחק הזה, כך שהזמן בפועל צפוי להיות איטי יותר.</p>
      )}
    </section>
  );
}
