import type { CoachModel } from "../../domain/coachModel";
import { compliance } from "../../domain/compliance";
import { formatDuration } from "../../domain/pace";
import type { PlannedRun, TrainingPlan } from "../../domain/types";
import { buildWorkout } from "../../domain/workouts";
import { COMPLIANCE_ICON, COMPLIANCE_LABEL, RUN_TYPE_LABEL, formatDate } from "../../ui/labels";
import type { SheetTarget } from "../workout/WorkoutSheet";
import { WorkoutSteps } from "../workout/WorkoutSteps";

interface Props {
  plan: TrainingPlan;
  model: CoachModel;
  open: (t: SheetTarget) => void;
}

export function TodayCard({ plan, model, open }: Props) {
  const todays = plan.runs.filter((r) => r.date === model.today);
  const next = plan.runs.find((r) => r.date > model.today);

  return (
    <section className="card today-card">
      <h2>האימון של היום</h2>
      {todays.length === 0 && (
        <>
          <p className="rest">יום מנוחה</p>
          {next && (
            <button type="button" className="next-run" onClick={() => open({ kind: "planned", runId: next.id })}>
              הבא: {RUN_TYPE_LABEL[next.type]} · {next.distanceKm} ק"מ · {formatDate(next.date)}
            </button>
          )}
        </>
      )}
      {todays.map((run) => (
        <TodayRun key={run.id} run={run} model={model} onOpen={() => open({ kind: "planned", runId: run.id })} />
      ))}
    </section>
  );
}

function TodayRun({ run, model, onOpen }: { run: PlannedRun; model: CoachModel; onOpen: () => void }) {
  const status = compliance(run, model.doneByPlanned.get(run.id), model.today);
  const expected = model.plannedStress.get(run.id);
  return (
    <div className={`today-run type-${run.type}`}>
      <div className="row-between">
        <div>
          <p className="today-type">{RUN_TYPE_LABEL[run.type]}</p>
          <p className="today-meta">
            {run.time && <><bdi dir="ltr">{run.time}</bdi> · </>}{run.distanceKm} ק"מ · כ-<bdi dir="ltr">{formatDuration(expected?.durationSec ?? 0)}</bdi> · עומס {Math.round(expected?.tss ?? 0)}
          </p>
        </div>
        {status !== "planned" && <span className={`status status-${status}`}>{COMPLIANCE_ICON[status]} {COMPLIANCE_LABEL[status]}</span>}
      </div>
      {run.note && <p className="small muted">{run.note}</p>}
      <WorkoutSteps workout={buildWorkout(run, model.paces)} />
      <button type="button" className="primary" onClick={onOpen}>
        {status === "planned" ? "פתיחה ותיעוד" : "פרטי האימון"}
      </button>
    </div>
  );
}
