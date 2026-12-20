import type { Ref } from "react";
import type { CoachModel } from "../../domain/coachModel";
import { compliance } from "../../domain/compliance";
import { addDays } from "../../domain/dates";
import type { CompletedRun, TrainingPlan } from "../../domain/types";
import { summarizeWeek } from "../../domain/weekSummary";
import { COMPLIANCE_ICON, COMPLIANCE_LABEL, RUN_TYPE_LABEL, RUN_TYPE_SHORT, formatShortDate } from "../../ui/labels";
import type { SheetTarget } from "../workout/WorkoutSheet";
import type { useDragToDay } from "./useDragToDay";

type Drag = ReturnType<typeof useDragToDay>;

interface Props {
  ref?: Ref<HTMLDivElement>;
  start: string;
  plan: TrainingPlan;
  completed: CompletedRun[];
  model: CoachModel;
  open: (t: SheetTarget) => void;
  drag: Drag;
}

export function WeekRow({ ref, start, plan, completed, model, open, drag }: Props) {
  const end = addDays(start, 6);
  const s = summarizeWeek(plan.runs, completed, start, end, model.today);
  const plannedIds = new Set(plan.runs.map((r) => r.id));
  const inWeek = (d: string) => d >= start && d <= end;
  const plannedTss = plan.runs.filter((r) => inWeek(r.date)).reduce((t, r) => t + (model.plannedStress.get(r.id)?.tss ?? 0), 0);
  const doneTss = completed.filter((r) => inWeek(r.date)).reduce((t, r) => t + (model.runStress.get(r.id)?.tss ?? 0), 0);
  const isCurrent = model.today >= start && model.today <= end;

  return (
    <div className={`cal-week${isCurrent ? " is-current" : ""}`} ref={ref}>
      <div className="cal-week-head">
        <span className="cal-range">{formatShortDate(start)}–{formatShortDate(end)}</span>
        {s.plannedRuns + completed.filter((r) => inWeek(r.date)).length > 0 && (
          <span className="muted">
            {s.doneKm}/{s.plannedKm} ק"מ · עומס {Math.round(doneTss)}/{Math.round(plannedTss)}
          </span>
        )}
      </div>
      <ol className="cal-grid">
        {Array.from({ length: 7 }, (_, i) => {
          const date = addDays(start, i);
          const runs = plan.runs.filter((r) => r.date === date);
          const extra = completed.filter((c) => c.date === date && !(c.plannedRunId && plannedIds.has(c.plannedRunId)));
          const empty = runs.length === 0 && extra.length === 0;
          return (
            <li
              key={date}
              data-date={date}
              className={`cal-day${date === model.today ? " is-today" : ""}${date < model.today ? " is-past" : ""}${drag.drag?.over === date ? " is-drop" : ""}`}
            >
              <span className="cal-date">{Number(date.slice(8))}</span>
              {runs.map((r) => {
                const st = compliance(r, model.doneByPlanned.get(r.id), model.today);
                const movable = !model.doneByPlanned.has(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    {...(movable ? drag.bind(r.id, `${RUN_TYPE_SHORT[r.type]} ${r.distanceKm}`) : {})}
                    className={`chip type-${r.type} status-${st}${movable ? " is-movable" : ""}${drag.drag?.id === r.id ? " is-dragging" : ""}`}
                    onClick={() => open({ kind: "planned", runId: r.id })}
                    aria-label={`${RUN_TYPE_LABEL[r.type]} ${r.distanceKm} ק"מ${r.time ? ` בשעה ${r.time}` : ""}, ${COMPLIANCE_LABEL[st]}`}
                  >
                    <span className="chip-type">{RUN_TYPE_SHORT[r.type]}</span>
                    <span className="chip-km">{r.distanceKm}</span>
                    {r.time && <span className="chip-time">{r.time}</span>}
                    {COMPLIANCE_ICON[st] && <span className="chip-status">{COMPLIANCE_ICON[st]}</span>}
                  </button>
                );
              })}
              {extra.map((c) => (
                <button key={c.id} type="button" className="chip chip-free" onClick={() => open({ kind: "completed", runId: c.id })} aria-label={`ריצה חופשית ${c.distanceKm} ק"מ`}>
                  <span className="chip-type">חופשית</span>
                  <span className="chip-km">{c.distanceKm}</span>
                </button>
              ))}
              {empty && (
                <button type="button" className="cal-add" onClick={() => open({ kind: "new", date })} aria-label="הוספה: ריצה או אימון">+</button>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
