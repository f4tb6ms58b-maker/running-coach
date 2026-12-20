import type { CoachModel } from "../../domain/coachModel";
import { formatDuration, formatPace } from "../../domain/pace";
import { formZone } from "../../domain/performance";
import { assessGoal, predictRaceTimeSec } from "../../domain/raceProjection";
import type { TrainingPlan } from "../../domain/types";
import { FORM_ZONE, GOAL_VERDICT_LABEL, formatLongDate, goalLabel } from "../../ui/labels";

/** The goal race: predicted time now, the goal, and the form forecast for race day. */
export function RaceCard({ plan, model }: { plan: TrainingPlan; model: CoachModel }) {
  const { goalDistanceKm, goalTimeMin } = plan.settings;
  const predicted = predictRaceTimeSec(model.fitness.vdot, goalDistanceKm);
  const goal = goalTimeMin ? assessGoal(predicted, goalDistanceKm, goalTimeMin) : null;
  const raceDay = model.series.find((d) => d.date === model.endDate);

  return (
    <section className="card stack race-card">
      <div className="row-between">
        <h2>{goalLabel(goalDistanceKm)}</h2>
        <span className="muted">{formatLongDate(model.endDate)}</span>
      </div>
      <p className="race-time">
        <bdi dir="ltr">{formatDuration(predicted)}</bdi>
        <span className="muted"> צפי לפי הכושר היום · <bdi dir="ltr">{formatPace(predicted / goalDistanceKm)}</bdi>/ק"מ</span>
      </p>
      {goal && (
        <p className={`goal goal-${goal.verdict}`}>
          יעד <bdi dir="ltr">{formatDuration(goal.goalSec)}</bdi>: {GOAL_VERDICT_LABEL[goal.verdict]}
        </p>
      )}
      {raceDay && (
        <p className="muted small">
          תחזית רעננות ביום היעד: <bdi dir="ltr">{raceDay.form > 0 ? "+" : ""}{Math.round(raceDay.form)}</bdi> ({FORM_ZONE[formZone(raceDay.form)].title}), אם מבצעים את התוכנית.
        </p>
      )}
    </section>
  );
}
