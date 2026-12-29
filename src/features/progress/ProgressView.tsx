import type { ReactNode } from "react";
import type { CoachModel } from "../../domain/coachModel";
import { addDays, daysBetween } from "../../domain/dates";
import { weekStart } from "../../domain/schedule";
import type { CompletedRun, TrainingPlan } from "../../domain/types";
import { summarizeWeek } from "../../domain/weekSummary";
import { ScreenHero } from "../../ui/ScreenHero";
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
  const lastFour = weeks.filter((w) => w.start <= current).slice(-4);
  const avgKm = lastFour.length ? Math.round((lastFour.reduce((t, w) => t + w.doneKm, 0) / lastFour.length) * 10) / 10 : 0;
  const longest = completed.reduce((m, r) => Math.max(m, r.distanceKm), 0);

  return (
    <div className="screen">
      <ScreenHero
        title="התקדמות"
        stats={[
          { label: `ק"מ ב-${completed.length} ריצות`, value: totalKm },
          { label: `ק"מ לשבוע, ${lastFour.length} אחרונים`, value: avgKm },
          { label: 'ק"מ בריצה הארוכה', value: longest || "–" },
        ]}
      />
      <div className="cols cols-wide">
        <div className="col">
          <section className="card">
            <h2>כושר, עייפות ורעננות</h2>
            <p className="muted small">
              כושר הוא ממוצע העומס של 6 השבועות האחרונים, עייפות של השבוע האחרון. רעננות = כושר פחות עייפות:
              שלילית בתקופת בנייה, וחיובית לקראת היעד בזכות הורדת העומס. בתוכנית ארוכה הקווים מראים נקודה אחת לשבוע; נגיעה בגרף מראה את הערכים בכל נקודה.
            </p>
            <PerformanceChart series={model.series} today={model.today} />
          </section>
          <section className="card">
            <h2>נפח שבועי</h2>
            <VolumeChart weeks={weeks} />
          </section>
        </div>
        <div className="col">
          <FitnessCard fitness={model.fitness} predictions={model.predictions} goalDistanceKm={plan.settings.goalDistanceKm} />
          <PacesCard paces={model.paces} settings={plan.settings} />
        </div>
      </div>
      {importCard}
      <RunLog plan={plan} completed={completed} model={model} open={open} />
    </div>
  );
}
