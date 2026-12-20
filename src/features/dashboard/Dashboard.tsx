import type { CoachModel } from "../../domain/coachModel";
import type { Athlete, CompletedRun, TrainingPlan } from "../../domain/types";
import type { SheetTarget } from "../workout/WorkoutSheet";
import { ActivityCard } from "../share/ActivityCard";
import type { ActivityLog } from "../../storage/types";
import { FormCard } from "./FormCard";
import { RaceCard } from "./RaceCard";
import { TodayHero } from "./TodayHero";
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
  return (
    <div className="screen">
      <TodayHero athlete={athlete} plan={plan} model={model} open={open} />
      <div className="cols">
        <div className="col">
          <WeekCard plan={plan} completed={completed} model={model} open={open} />
        </div>
        <div className="col">
          {activity && <ActivityCard log={activity} athleteId={plan.athleteId} />}
          <FormCard model={model} onMore={showProgress} />
          <RaceCard plan={plan} model={model} />
        </div>
      </div>
    </div>
  );
}
