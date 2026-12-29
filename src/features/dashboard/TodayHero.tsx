import type { CoachModel } from "../../domain/coachModel";
import { compliance } from "../../domain/compliance";
import { daysBetween } from "../../domain/dates";
import { formatDuration } from "../../domain/pace";
import type { Athlete, PlannedRun, TrainingPlan } from "../../domain/types";
import { buildWorkout, type Workout } from "../../domain/workouts";
import { COMPLIANCE_ICON, COMPLIANCE_LABEL, formatDate, formatKm, formatLongDate, runTitle } from "../../ui/labels";
import { PaceRangeText } from "../../ui/PaceRangeText";
import { useMagnet } from "../../ui/useMagnet";
import { WorkoutProfile } from "../../ui/WorkoutProfile";
import type { SheetTarget } from "../workout/WorkoutSheet";

interface Props {
  athlete: Athlete;
  plan: TrainingPlan;
  model: CoachModel;
  open: (t: SheetTarget) => void;
}

/** The heart of the session in one line: the hard part, or the pace of an easy run. */
function mainSet(workout: Workout) {
  const work = workout.steps.find((s) => s.kind === "work");
  const s = work ?? workout.steps[0];
  return (
    <>
      {work?.repeat ? `${work.repeat} × ${formatKm(work.distanceKm)}` : work ? formatKm(work.distanceKm) : "כל הריצה"} בקצב <PaceRangeText range={s.pace} />
    </>
  );
}

/** Today, on the track: the day's workout large, its shape, and where the plan stands. */
export function TodayHero({ athlete, plan, model, open }: Props) {
  const todays = plan.runs.filter((r) => r.date === model.today);
  const next = plan.runs.find((r) => r.date > model.today);
  const start = plan.runs[0]?.date ?? model.today;
  const total = Math.max(1, daysBetween(start, model.endDate));
  const daysLeft = daysBetween(model.today, model.endDate);
  const done = Math.min(100, Math.max(0, (daysBetween(start, model.today) / total) * 100));
  const goal = daysLeft > 0 ? `עוד ${daysLeft} ימים ליעד` : daysLeft === 0 ? "היום זה היום!" : "התוכנית הושלמה";

  return (
    <header className="hero today-hero">
      <p className="hero-top">
        <span>שלום {athlete.name}</span>
        <span>{formatLongDate(model.today)}</span>
      </p>
      {todays.length === 0 ? (
        <div className="today-rest">
          <h1 className="hero-title">יום מנוחה</h1>
          <p className="hero-sub">הגוף נבנה בימים כאלה. שתייה, שינה טובה, ואולי הליכה קלה.</p>
          {next && (
            <button type="button" className="hero-next" onClick={() => open({ kind: "planned", runId: next.id })}>
              האימון הבא: {runTitle(next)}, {next.distanceKm} ק"מ, {formatDate(next.date)}
            </button>
          )}
        </div>
      ) : (
        todays.map((run, i) => <TodayRun key={run.id} run={run} model={model} first={i === 0} onOpen={() => open({ kind: "planned", runId: run.id })} />)
      )}
      <div className="plan-lane" role="img" aria-label={`${goal}. עברו ${Math.round(done)}% מהתוכנית.`}>
        <span className="plan-lane-track"><span className="plan-lane-mark" style={{ insetInlineStart: `${done}%` }} /></span>
        <span className="plan-lane-text">{goal}</span>
      </div>
    </header>
  );
}

function TodayRun({ run, model, first, onOpen }: { run: PlannedRun; model: CoachModel; first: boolean; onOpen: () => void }) {
  const magnet = useMagnet<HTMLButtonElement>();
  const status = compliance(run, model.doneByPlanned.get(run.id), model.today);
  const expected = model.plannedStress.get(run.id);
  const workout = buildWorkout(run, model.paces);
  return (
    <div className={`today-run type-${run.type}`}>
      <div className="today-head">
        <h1 className="hero-title">{runTitle(run)}</h1>
        {status !== "planned" && <span className={`hero-status status-${status}`}>{COMPLIANCE_ICON[status]} {COMPLIANCE_LABEL[status]}</span>}
      </div>
      <dl className="scoreboard">
        <div><dt>ק"מ</dt><dd>{run.distanceKm}</dd></div>
        <div><dt>זמן משוער</dt><dd><bdi dir="ltr">{formatDuration(expected?.durationSec ?? 0)}</bdi></dd></div>
        <div><dt>עומס</dt><dd>{Math.round(expected?.tss ?? 0)}</dd></div>
        {run.time && <div><dt>שעה</dt><dd><bdi dir="ltr">{run.time}</bdi></dd></div>}
      </dl>
      <WorkoutProfile workout={workout} paces={model.paces} rise={first} label={`מבנה האימון: ${runTitle(run)}`} />
      <p className="hero-sub">{mainSet(workout)}</p>
      {run.note && <p className="hero-sub">{run.note}</p>}
      <button ref={magnet} type="button" className="bib" onClick={onOpen}>
        {status === "planned" ? "פתיחה ותיעוד" : "פרטי האימון"}
      </button>
    </div>
  );
}
