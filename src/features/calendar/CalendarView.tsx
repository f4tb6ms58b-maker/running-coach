import { useEffect, useRef } from "react";
import { InfoTip } from "../../ui/InfoTip";
import type { CoachModel } from "../../domain/coachModel";
import { addDays, daysBetween } from "../../domain/dates";
import { weekStart } from "../../domain/schedule";
import type { CompletedRun, TrainingPlan } from "../../domain/types";
import { DAY_LETTERS } from "../../ui/labels";
import type { SheetTarget } from "../workout/WorkoutSheet";
import { useDragToDay } from "./useDragToDay";
import { WeekRow } from "./WeekRow";

interface Props {
  plan: TrainingPlan;
  completed: CompletedRun[];
  model: CoachModel;
  open: (t: SheetTarget) => void;
  /** Move a planned workout to another day. */
  moveTo: (runId: string, date: string) => void;
}

export function CalendarView({ plan, completed, model, open, moveTo }: Props) {
  const firstLog = completed.reduce((min, r) => (r.date < min ? r.date : min), plan.settings.startDate);
  const first = weekStart(firstLog);
  const last = weekStart(model.endDate > model.today ? model.endDate : model.today);
  const weeks = Array.from({ length: daysBetween(first, last) / 7 + 1 }, (_, i) => addDays(first, i * 7));
  const thisWeek = useRef<HTMLDivElement>(null);
  const drag = useDragToDay((id, date) => {
    if (plan.runs.find((r) => r.id === id)?.date !== date) moveTo(id, date);
  });

  useEffect(() => {
    thisWeek.current?.scrollIntoView({ block: "start" });
  }, []);

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>לוח אימונים</h1>
        <button type="button" onClick={() => thisWeek.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>השבוע</button>
      </header>
      <p className="muted small cal-tip">טיפ: גוררים אימון ליום אחר. בטלפון: לחיצה ארוכה על האימון, ואז גרירה.</p>
      {drag.drag && (
        <div className="drag-ghost" style={{ left: drag.drag.x, top: drag.drag.y }} aria-hidden="true">{drag.drag.label}</div>
      )}
      <div className="cal">
        <ol className="cal-days" aria-hidden="true">
          {DAY_LETTERS.map((d) => <li key={d}>{d}</li>)}
        </ol>
        {weeks.map((ws) => (
          <WeekRow
            key={ws}
            ref={ws === weekStart(model.today) ? thisWeek : undefined}
            start={ws}
            plan={plan}
            completed={completed}
            model={model}
            open={open}
            drag={drag}
          />
        ))}
      </div>
      <Legend />
    </div>
  );
}

function Legend() {
  return (
    <ul className="legend cal-legend">
      <li><span className="status status-complete">✓</span> בוצע</li>
      <li><span className="status status-partial">◐</span> חלקית</li>
      <li><span className="status status-off">!</span> רחוק מהתכנון</li>
      <li><span className="status status-missed">✕</span> הוחמץ</li>
      <li><InfoTip term="compliance" /></li>
      <li className="type-recovery"><span className="swatch" /> התאוששות</li>
      <li className="type-quality"><span className="swatch" /> איכות</li>
      <li className="type-long"><span className="swatch" /> ארוכה</li>
      <li><InfoTip term="types" /></li>
    </ul>
  );
}
