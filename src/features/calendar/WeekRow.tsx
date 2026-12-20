import { type Ref, memo } from "react";
import type { CoachModel } from "../../domain/coachModel";
import { compliance } from "../../domain/compliance";
import { addDays } from "../../domain/dates";
import type { CompletedRun, PlannedRun, TrainingPlan } from "../../domain/types";
import { summarizeWeek } from "../../domain/weekSummary";
import { buildWorkout } from "../../domain/workouts";
import { WorkoutProfile } from "../../ui/WorkoutProfile";
import { COMPLIANCE_ICON, COMPLIANCE_LABEL, runShort, runTitle, formatShortDate } from "../../ui/labels";
import type { SheetTarget } from "../workout/WorkoutSheet";
import type { useDragToDay } from "./useDragToDay";

type Bind = ReturnType<typeof useDragToDay>["bind"];

/** The plan's runs and the logged runs, grouped by date once for the whole calendar. */
export interface DayIndex {
  planned: Map<string, PlannedRun[]>;
  /** Logged runs that are not the result of a workout in the plan. */
  free: Map<string, CompletedRun[]>;
}

interface Props {
  ref?: Ref<HTMLDivElement>;
  start: string;
  plan: TrainingPlan;
  completed: CompletedRun[];
  model: CoachModel;
  open: (t: SheetTarget) => void;
  days: DayIndex;
  bind: Bind;
  /** The workout being dragged, if any. */
  draggingId: string | null;
  /** The day under the dragged workout, when it is in this week. */
  dropDate: string | null;
}

/** One week of the calendar. Memoized: while dragging, only the weeks involved re-render. */
export const WeekRow = memo(function WeekRow({ ref, start, plan, completed, model, open, days, bind, draggingId, dropDate }: Props) {
  const end = addDays(start, 6);
  const s = summarizeWeek(plan.runs, completed, start, end, model.today);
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
          const runs = days.planned.get(date) ?? [];
          const extra = days.free.get(date) ?? [];
          const empty = runs.length === 0 && extra.length === 0;
          return (
            <li
              key={date}
              data-date={date}
              className={`cal-day${date === model.today ? " is-today" : ""}${date < model.today ? " is-past" : ""}${dropDate === date ? " is-drop" : ""}`}
            >
              <span className="cal-date">{Number(date.slice(8))}</span>
              {runs.map((r) => {
                const st = compliance(r, model.doneByPlanned.get(r.id), model.today);
                const movable = !model.doneByPlanned.has(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    {...(movable ? bind(r.id, `${runShort(r)} ${r.distanceKm}`) : {})}
                    className={`chip type-${r.type} status-${st}${movable ? " is-movable" : ""}${draggingId === r.id ? " is-dragging" : ""}`}
                    onClick={() => open({ kind: "planned", runId: r.id })}
                    aria-label={`${runTitle(r)} ${r.distanceKm} ק"מ${r.time ? ` בשעה ${r.time}` : ""}, ${COMPLIANCE_LABEL[st]}`}
                  >
                    <span className="chip-type">{runShort(r)}</span>
                    <span className="chip-km">{r.distanceKm}</span>
                    <WorkoutProfile workout={buildWorkout(r, model.paces)} paces={model.paces} />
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
});
