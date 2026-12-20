import type { CoachModel } from "../../domain/coachModel";
import { daysBetween } from "../../domain/dates";
import type { Athlete, CompletedRun, TrainingPlan } from "../../domain/types";
import type { SheetTarget } from "../workout/WorkoutSheet";
import { FitnessCard } from "../fitness/FitnessCard";
import { ActivityCard } from "../share/ActivityCard";
import type { ActivityLog } from "../../storage/types";
import { FormCard } from "./FormCard";
import { RaceCard } from "./RaceCard";
import { TodayCard } from "./TodayCard";
import { WeekCard } from "./WeekCard";

interface Props {
  athlete: Athlete;
  plan: TrainingPlan;
  completed: CompletedRun[];
  model: CoachModel;
  open: (t: SheetTarget) => void;
  showProgress: () => void;
  /** Shared page only. */
  activity?: ActivityLog;
}

export function Dashboard({ athlete, plan, completed, model, open, showProgress, activity }: Props) {
  const daysLeft = daysBetween(model.today, model.endDate);
  return (
    <div className="screen">
      <header className="hero">
        <p className="hero-kicker">שלום {athlete.name}</p>
        <h1>{daysLeft > 0 ? `עוד ${daysLeft} ימים ליעד` : daysLeft === 0 ? "היום זה היום!" : "התוכנית הושלמה"}</h1>
      </header>
      <div className="cols">
        <div className="col">
          <TodayCard plan={plan} model={model} open={open} />
          <WeekCard plan={plan} completed={completed} model={model} open={open} />
        </div>
        <div className="col">
          {activity && <ActivityCard log={activity} athleteId={plan.athleteId} />}
          <FormCard model={model} onMore={showProgress} />
          <RaceCard plan={plan} model={model} />
          <FitnessCard fitness={model.fitness} predictions={model.predictions} goalDistanceKm={plan.settings.goalDistanceKm} />
        </div>
      </div>
    </div>
  );
}
