import { useState } from "react";
import type { CoachModel } from "../../domain/coachModel";
import { compliance } from "../../domain/compliance";
import { formatDuration } from "../../domain/pace";
import { LONG_INFO, SESSION_INFO } from "../../domain/qualitySessions";
import { targetPace } from "../../domain/trainingPaces";
import type { CompletedRun, TrainingPlan } from "../../domain/types";
import { buildWorkout } from "../../domain/workouts";
import type { AthleteActions } from "../../state/useAthleteData";
import { COMPLIANCE_ICON, COMPLIANCE_LABEL, runTitle, formatLongDate } from "../../ui/labels";
import { Sheet } from "../../ui/Sheet";
import { InfoTip } from "../../ui/InfoTip";
import { StatTile } from "../../ui/StatTile";
import { LogRunForm } from "../log/LogRunForm";
import { EditRunForm } from "./EditRunForm";
import { GarminExport } from "./GarminExport";
import { RunResult } from "./RunResult";
import { WorkoutSteps } from "./WorkoutSteps";

export type SheetTarget =
  | { kind: "planned"; runId: string }
  | { kind: "completed"; runId: string }
  | { kind: "new"; date: string };

interface Props {
  target: SheetTarget;
  plan: TrainingPlan;
  completed: CompletedRun[];
  model: CoachModel;
  actions: AthleteActions;
  onClose: () => void;
}

export function WorkoutSheet({ target, plan, completed, model, actions, onClose }: Props) {
  if (target.kind === "new") return <NewOnDay date={target.date} model={model} actions={actions} onClose={onClose} />;

  if (target.kind === "completed") {
    const run = completed.find((r) => r.id === target.runId);
    if (!run) return null;
    return (
      <Sheet title={`ריצה חופשית · ${formatLongDate(run.date)}`} onClose={onClose}>
        <RunResult run={run} stress={model.runStress.get(run.id)} today={model.today} onDelete={() => { actions.deleteRun(run.id); onClose(); }} />
      </Sheet>
    );
  }

  const run = plan.runs.find((r) => r.id === target.runId);
  if (!run) return null;
  const done = model.doneByPlanned.get(run.id);
  const status = compliance(run, done, model.today);
  const workout = buildWorkout(run, model.paces);
  const expected = model.plannedStress.get(run.id);

  return (
    <Sheet title={runTitle(run)} onClose={onClose}>
      <div className="row-between">
        <span>{formatLongDate(run.date)}{run.time && <> · <bdi dir="ltr">{run.time}</bdi></>}</span>
        <span className={`status status-${status}`}>{COMPLIANCE_ICON[status]} {COMPLIANCE_LABEL[status]}</span>
      </div>
      <div className="stats">
        <StatTile label="מרחק" value={`${run.distanceKm} ק"מ`} />
        <StatTile label="זמן משוער" value={<bdi dir="ltr">{formatDuration(expected?.durationSec ?? 0)}</bdi>} />
        <StatTile label={<>עומס צפוי <InfoTip term="load" /></>} value={Math.round(expected?.tss ?? 0)} sub="נקודות" />
      </div>
      {run.type === "quality" && run.session && <p className="session-about"><strong>למה האימון הזה?</strong> {SESSION_INFO[run.session].about}</p>}
      {run.type === "long" && !run.race && <p className="session-about"><strong>למה האימון הזה?</strong> {LONG_INFO[run.longStyle ?? "easy"].about}</p>}
      {run.race && <p className="session-about"><strong>{run.note ?? "יום המרוץ"}</strong> · מתחילים מעט לאט מהקצב, ומגבירים רק אחרי חצי הדרך. בהצלחה!</p>}
      {run.note && !run.race && <p className="notice">{run.note}</p>}
      <h3>מבנה האימון</h3>
      <WorkoutSteps workout={workout} />
      {done ? (
        <RunResult run={done} stress={model.runStress.get(done.id)} target={targetPace(run, model.paces)} planned={run} today={model.today} onDelete={() => actions.deleteRun(done.id)} />
      ) : (
        <>
          <GarminExport run={run} workout={workout} />
          {run.date <= model.today ? (
            <LogRunForm key={run.id} planned={run} date={run.date} paces={model.paces} onSave={(r) => actions.logRun(r)} />
          ) : (
            // A future workout: logging is the exception (ran it early), so keep it out of the way.
            <details className="move">
              <summary>רצתי את האימון הזה מוקדם</summary>
              <LogRunForm key={run.id} planned={run} date={model.today} paces={model.paces} onSave={(r) => actions.logRun(r)} />
            </details>
          )}
        </>
      )}
      <details className="move">
        <summary>עריכת האימון (סוג, מרחק, יום ושעה)</summary>
        <EditRunForm
          key={`${run.id}-${run.date}-${run.time ?? ""}-${run.distanceKm}-${run.type}`}
          run={run}
          date={run.date}
          submitLabel="שמירת השינויים"
          onSave={(c) => actions.editPlannedRun(run.id, c)}
          onDelete={() => { actions.removePlannedRun(run.id); onClose(); }}
        />
      </details>
    </Sheet>
  );
}

/** An empty spot in the calendar (or the + button): log a run, or add a workout to the plan. */
function NewOnDay({ date, model, actions, onClose }: { date: string; model: CoachModel; actions: AthleteActions; onClose: () => void }) {
  const [mode, setMode] = useState<"log" | "plan">(date > model.today ? "plan" : "log");
  return (
    <Sheet title={mode === "log" ? "תיעוד ריצה" : "אימון חדש בתוכנית"} onClose={onClose}>
      <div className="segmented" role="group" aria-label="מה להוסיף">
        <button type="button" className={mode === "log" ? "active" : ""} aria-pressed={mode === "log"} onClick={() => setMode("log")}>ריצה שעשיתי</button>
        <button type="button" className={mode === "plan" ? "active" : ""} aria-pressed={mode === "plan"} onClick={() => setMode("plan")}>אימון מתוכנן</button>
      </div>
      {mode === "log" ? (
        <LogRunForm date={date <= model.today ? date : model.today} paces={model.paces} onSave={(r) => { actions.logRun(r); onClose(); }} />
      ) : (
        <EditRunForm date={date} submitLabel="הוספה לתוכנית" onSave={async (r) => { await actions.addPlannedRun(r); onClose(); }} />
      )}
    </Sheet>
  );
}
