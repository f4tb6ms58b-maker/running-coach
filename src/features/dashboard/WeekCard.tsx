import type { CoachModel } from "../../domain/coachModel";
import { compliance } from "../../domain/compliance";
import { addDays } from "../../domain/dates";
import { weekStart } from "../../domain/schedule";
import type { CompletedRun, TrainingPlan } from "../../domain/types";
import { summarizeWeek } from "../../domain/weekSummary";
import { COMPLIANCE_ICON, COMPLIANCE_LABEL, DAY_LETTERS, runTitle } from "../../ui/labels";
import type { SheetTarget } from "../workout/WorkoutSheet";

interface Props {
  plan: TrainingPlan;
  completed: CompletedRun[];
  model: CoachModel;
  open: (t: SheetTarget) => void;
}

export function WeekCard({ plan, completed, model, open }: Props) {
  const from = weekStart(model.today);
  const to = addDays(from, 6);
  const s = summarizeWeek(plan.runs, completed, from, to, model.today);
  const pct = s.plannedKm > 0 ? Math.min(100, (s.doneKm / s.plannedKm) * 100) : 0;

  return (
    <section className="card stack week-card">
      <div className="row-between">
        <h2>השבוע</h2>
        <span className="muted">{s.doneRuns}/{s.plannedRuns} אימונים</span>
      </div>
      <div>
        <div className="progress" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="ק״מ שבוצעו השבוע">
          <span style={{ width: `${pct}%` }} />
        </div>
        <p className="progress-label">
          <strong>{s.doneKm}</strong> מתוך {s.plannedKm} ק"מ
          {s.missedRuns > 0 && <span className="status status-missed"> · {s.missedRuns} הוחמצו</span>}
        </p>
      </div>
      <ol className="week-strip">
        {DAY_LETTERS.map((letter, i) => {
          const date = addDays(from, i);
          const runs = plan.runs.filter((r) => r.date === date);
          return (
            <li key={date} className={date === model.today ? "is-today" : ""}>
              <span className="muted">{letter}</span>
              {runs.length === 0 && <span className="dot dot-rest" role="img" aria-label="מנוחה" />}
              {runs.map((r) => {
                const st = compliance(r, model.doneByPlanned.get(r.id), model.today);
                return (
                  <button
                    key={r.id}
                    type="button"
                    className={`dot type-${r.type} status-${st}`}
                    onClick={() => open({ kind: "planned", runId: r.id })}
                    aria-label={`${runTitle(r)}, ${COMPLIANCE_LABEL[st]}`}
                  >
                    {COMPLIANCE_ICON[st]}
                  </button>
                );
              })}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
