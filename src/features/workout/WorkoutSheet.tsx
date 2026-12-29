import { type ComponentProps, useRef, useState } from "react";
import type { CoachModel } from "../../domain/coachModel";
import { compliance } from "../../domain/compliance";
import { formatDuration } from "../../domain/pace";
import { LONG_INFO, SESSION_INFO } from "../../domain/qualitySessions";
import { type TrainingPaces, targetPace } from "../../domain/trainingPaces";
import type { CompletedRun, PlannedRun, TrainingPlan } from "../../domain/types";
import type { LoggedValues } from "../../domain/runEdit";
import { matchPlanned } from "../../domain/runImport";
import { addDays } from "../../domain/dates";
import type { GarminProvider } from "../../integrations/garmin/types";
import { buildWorkout } from "../../domain/workouts";
import type { AthleteActions } from "../../state/useAthleteData";
import { COMPLIANCE_ICON, COMPLIANCE_LABEL, runTitle, formatLongDate } from "../../ui/labels";
import { Sheet } from "../../ui/Sheet";
import { InfoTip } from "../../ui/InfoTip";
import { LogRunForm } from "../log/LogRunForm";
import { EditRunForm } from "./EditRunForm";
import { GarminExport } from "./GarminExport";
import { LogJump } from "./LogJump";
import { RunResult } from "./RunResult";
import { WorkoutSteps } from "./WorkoutSteps";
import { WorkoutProfile } from "../../ui/WorkoutProfile";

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
  /** Garmin for this athlete, when the build has it. */
  garmin?: GarminProvider;
  onClose: () => void;
}

/** Planned workouts a free run could belong to: not done yet, within 3 days, nearest first. */
function linkCandidates(run: CompletedRun, plan: TrainingPlan, model: CoachModel): PlannedRun[] {
  return plan.runs
    .filter((p) => !model.doneByPlanned.has(p.id) && p.date >= addDays(run.date, -3) && p.date <= addDays(run.date, 3))
    .sort((a, b) => Math.abs(Date.parse(a.date) - Date.parse(run.date)) - Math.abs(Date.parse(b.date) - Date.parse(run.date)));
}

export function WorkoutSheet({ target, plan, completed, model, actions, garmin, onClose }: Props) {
  const logForm = useRef<HTMLDivElement>(null);
  if (target.kind === "new") return <NewOnDay date={target.date} plan={plan} model={model} actions={actions} onClose={onClose} />;

  if (target.kind === "completed") {
    const run = completed.find((r) => r.id === target.runId);
    if (!run) return null;
    return (
      <Sheet title={`ריצה חופשית · ${formatLongDate(run.date)}`} onClose={onClose}>
        <LoggedRun
          run={run}
          paces={model.paces}
          onEdit={(v) => { actions.editRun(run, v); onClose(); }}
          stress={model.runStress.get(run.id)}
          today={model.today}
          candidates={linkCandidates(run, plan, model)}
          onLink={(plannedRunId) => { actions.linkRun(run.id, plannedRunId); onClose(); }}
          onDelete={() => { actions.deleteRun(run.id); onClose(); }}
        />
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
    <Sheet
      title={runTitle(run)}
      onClose={onClose}
      footer={!done && run.date <= model.today && <LogJump key={run.id} form={logForm} />}
      band={
        <>
          <div className="row-between">
            <span>{formatLongDate(run.date)}{run.time && <> · <bdi dir="ltr">{run.time}</bdi></>}</span>
            <span className="hero-status">{COMPLIANCE_ICON[status]} {COMPLIANCE_LABEL[status]}</span>
          </div>
          <dl className="scoreboard">
            <div><dt>ק"מ</dt><dd>{run.distanceKm}</dd></div>
            <div><dt>זמן משוער</dt><dd><bdi dir="ltr">{formatDuration(expected?.durationSec ?? 0)}</bdi></dd></div>
            <div><dt>עומס צפוי <InfoTip term="load" /></dt><dd>{Math.round(expected?.tss ?? 0)}</dd></div>
          </dl>
          <div className={`type-${run.type}`}>
            <WorkoutProfile workout={workout} paces={model.paces} rise label={`מבנה האימון: ${runTitle(run)}`} />
          </div>
        </>
      }
    >
      {run.type === "quality" && run.session && <p className="session-about"><strong>למה האימון הזה?</strong> {SESSION_INFO[run.session].about}</p>}
      {run.type === "long" && !run.race && <p className="session-about"><strong>למה האימון הזה?</strong> {LONG_INFO[run.longStyle ?? "easy"].about}</p>}
      {run.race && <p className="session-about"><strong>{run.note ?? "יום המרוץ"}</strong> · מתחילים מעט לאט מהקצב, ומגבירים רק אחרי חצי הדרך. בהצלחה!</p>}
      {run.note && !run.race && <p className="notice">{run.note}</p>}
      <h3>מבנה האימון</h3>
      <WorkoutSteps workout={workout} />
      {done ? (
        <LoggedRun
          key={done.id}
          run={done}
          paces={model.paces}
          expectedSec={expected?.durationSec}
          onEdit={(v) => actions.editRun(done, v)}
          stress={model.runStress.get(done.id)}
          target={targetPace(run, model.paces)}
          planned={run}
          today={model.today}
          onLink={(plannedRunId) => actions.linkRun(done.id, plannedRunId)}
          onDelete={() => actions.deleteRun(done.id)}
        />
      ) : (
        <>
          <GarminExport run={run} workout={workout} garmin={garmin} actions={actions} />
          {run.date <= model.today ? (
            <div className="log-anchor" ref={logForm}>
              <LogRunForm key={run.id} planned={run} date={run.date} paces={model.paces} expectedSec={expected?.durationSec} onSave={(r) => actions.logRun(r)} />
            </div>
          ) : (
            // A future workout: logging is the exception (ran it early), so keep it out of the way.
            <details className="move">
              <summary>רצתי את האימון הזה מוקדם</summary>
              <LogRunForm key={run.id} planned={run} date={model.today} paces={model.paces} expectedSec={expected?.durationSec} onSave={(r) => actions.logRun(r)} />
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

/** A logged run: what was run, or the same form again to correct it. */
function LoggedRun({ run, planned, paces, expectedSec, onEdit, ...result }: Omit<ComponentProps<typeof RunResult>, "onEdit"> & { paces: TrainingPaces; expectedSec?: number; onEdit: (v: LoggedValues) => void }) {
  const [editing, setEditing] = useState(false);
  if (!editing) return <RunResult run={run} planned={planned} onEdit={() => setEditing(true)} {...result} />;
  return (
    <section className="stack">
      <LogRunForm
        planned={planned}
        run={run}
        date={run.date}
        paces={paces}
        expectedSec={expectedSec}
        onSave={(v) => { onEdit({ ...v, plannedRunId: run.plannedRunId }); setEditing(false); }}
      />
      <button type="button" onClick={() => setEditing(false)}>ביטול</button>
    </section>
  );
}

/** An empty spot in the calendar (or the + button): log a run, or add a workout to the plan. */
function NewOnDay({ date, plan, model, actions, onClose }: { date: string; plan: TrainingPlan; model: CoachModel; actions: AthleteActions; onClose: () => void }) {
  const [mode, setMode] = useState<"log" | "plan">(date > model.today ? "plan" : "log");
  return (
    <Sheet title={mode === "log" ? "תיעוד ריצה" : "אימון חדש בתוכנית"} onClose={onClose}>
      <div className="segmented" role="group" aria-label="מה להוסיף">
        <button type="button" className={mode === "log" ? "active" : ""} aria-pressed={mode === "log"} onClick={() => setMode("log")}>ריצה שעשיתי</button>
        <button type="button" className={mode === "plan" ? "active" : ""} aria-pressed={mode === "plan"} onClick={() => setMode("plan")}>אימון מתוכנן</button>
      </div>
      {mode === "log" ? (
        <LogRunForm date={date <= model.today ? date : model.today} paces={model.paces} findPlanned={(d, km) => matchPlanned(d, km, plan.runs, (id) => model.doneByPlanned.has(id))} onSave={(r) => { actions.logRun(r); onClose(); }} />
      ) : (
        <EditRunForm date={date} submitLabel="הוספה לתוכנית" onSave={async (r) => { await actions.addPlannedRun(r); onClose(); }} />
      )}
    </Sheet>
  );
}
