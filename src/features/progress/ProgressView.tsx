import type { ReactNode } from "react";
import type { CoachModel } from "../../domain/coachModel";
import { InfoTip } from "../../ui/InfoTip";
import { addDays, daysBetween } from "../../domain/dates";
import { formZone } from "../../domain/performance";
import { weekStart } from "../../domain/schedule";
import type { CompletedRun, TrainingPlan } from "../../domain/types";
import { summarizeWeek } from "../../domain/weekSummary";
import { FORM_ZONE } from "../../ui/labels";
import { StatTile } from "../../ui/StatTile";
import { FitnessCard } from "../fitness/FitnessCard";
import { PacesCard } from "../paces/PacesCard";
import type { SheetTarget } from "../workout/WorkoutSheet";
import { PerformanceChart } from "./PerformanceChart";
import { RunLog } from "./RunLog";
import { VolumeChart } from "./VolumeChart";

interface Props {
  plan: TrainingPlan;
  completed: CompletedRun[];
  model: CoachModel;
  open: (t: SheetTarget) => void;
  /** Importing runs from the watch. */
  importCard?: ReactNode;
}

export function ProgressView({ plan, completed, model, open, importCard }: Props) {
  const first = weekStart(model.series[0]?.date ?? plan.settings.startDate);
  const last = weekStart(model.endDate);
  const current = weekStart(model.today);
  const weeks = Array.from({ length: daysBetween(first, last) / 7 + 1 }, (_, i) => {
    const start = addDays(first, i * 7);
    const s = summarizeWeek(plan.runs, completed, start, addDays(start, 6), model.today);
    return { start, plannedKm: s.plannedKm, doneKm: s.doneKm, isCurrent: start === current };
  });
  const totalKm = Math.round(completed.reduce((t, r) => t + r.distanceKm, 0) * 10) / 10;
  const load = model.load;

  return (
    <div className="screen">
      <header className="screen-head"><h1>התקדמות</h1></header>
      <div className="stats stats-4">
        <StatTile label={<>כושר <InfoTip term="fitness" /></>} value={Math.round(load?.fitness ?? 0)} />
        <StatTile label={<>עייפות <InfoTip term="fatigue" /></>} value={Math.round(load?.fatigue ?? 0)} />
        <StatTile label={<>רעננות <InfoTip term="form" /></>} value={<bdi dir="ltr">{Math.round(load?.form ?? 0)}</bdi>} sub={load && FORM_ZONE[formZone(load.form)].title} />
        <StatTile label='סה"כ תועד' value={`${totalKm} ק"מ`} sub={`${completed.length} ריצות`} />
      </div>
      <section className="card">
        <h2>כושר, עייפות ורעננות</h2>
        <p className="muted small">
          כושר הוא ממוצע העומס של 6 השבועות האחרונים, עייפות של השבוע האחרון. רעננות = כושר פחות עייפות:
          שלילית בתקופת בנייה, וחיובית לקראת היעד בזכות הורדת העומס.
        </p>
        <PerformanceChart series={model.series} today={model.today} />
      </section>
      <section className="card">
        <h2>נפח שבועי</h2>
        <VolumeChart weeks={weeks} />
      </section>
      <div className="cols">
        <div className="col"><FitnessCard fitness={model.fitness} predictions={model.predictions} goalDistanceKm={plan.settings.goalDistanceKm} /></div>
        <div className="col"><PacesCard paces={model.paces} settings={plan.settings} /></div>
      </div>
      {importCard}
      <RunLog plan={plan} completed={completed} model={model} open={open} />
    </div>
  );
}
