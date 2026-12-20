import { formatDuration } from "../../domain/pace";
import type { TrainingPlan } from "../../domain/types";
import { RUN_TYPE_LABEL, formatLongDate, goalLabel } from "../../ui/labels";

export function PlanFacts({ plan, onRebuild }: { plan: TrainingPlan; onRebuild: () => void }) {
  const s = plan.settings;
  const rows: [string, string][] = [
    ["מטרה", `${goalLabel(s.goalDistanceKm)}${s.goalTimeMin ? ` ב-${formatDuration(s.goalTimeMin * 60)}` : ""}`],
    ...(s.raceName && s.raceDate ? [["מרוץ", `${s.raceName}, ${formatLongDate(s.raceDate)}`] as [string, string]] : []),
    ["משך", `${s.weeks} שבועות`],
    ...(s.weeklyKmMin !== undefined ? [['נפח שבועי', `${s.weeklyKmMin}–${s.weeklyKmMax} ק"מ`] as [string, string]] : []),
    ["התחלה", formatLongDate(s.startDate)],
    ["שבוע טיפוסי", s.weeklyTypes.map((t) => RUN_TYPE_LABEL[t]).join(" · ")],
  ];
  return (
    <section className="card stack">
      <h2>התוכנית</h2>
      <dl className="facts">
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <button type="button" className="primary" onClick={onRebuild}>עדכון התוכנית (מטרה, מרוץ, נפח)</button>
    </section>
  );
}
