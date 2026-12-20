import type { CoachModel } from "../../domain/coachModel";
import { formatDuration, formatPace, paceSecPerKm } from "../../domain/pace";
import { classifyPace, targetPace } from "../../domain/trainingPaces";
import type { CompletedRun, TrainingPlan } from "../../domain/types";
import { PACE_VERDICT_LABEL, runTitle, formatDate } from "../../ui/labels";
import type { SheetTarget } from "../workout/WorkoutSheet";

interface Props {
  plan: TrainingPlan;
  completed: CompletedRun[];
  model: CoachModel;
  open: (t: SheetTarget) => void;
}

export function RunLog({ plan, completed, model, open }: Props) {
  const byId = new Map(plan.runs.map((r) => [r.id, r]));
  const sorted = [...completed].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section className="card">
      <h2>יומן ריצות</h2>
      {sorted.length === 0 && <p className="muted">עוד לא תועדו ריצות. אחרי כל ריצה, תעדו אותה מהלוח או מכפתור ה-+, או ייבאו מהשעון.</p>}
      <ul className="log">
        {sorted.map((r) => {
          const planned = r.plannedRunId ? byId.get(r.plannedRunId) : undefined;
          const pace = paceSecPerKm(r.distanceKm, r.durationSec);
          const target = planned && targetPace(planned, model.paces);
          const verdict = target && !r.unmeasured ? classifyPace(pace, target) : undefined;
          return (
            <li key={r.id}>
              <button
                type="button"
                className={`log-row type-${planned?.type ?? "free"}`}
                onClick={() => open(planned ? { kind: "planned", runId: planned.id } : { kind: "completed", runId: r.id })}
              >
                <span className="log-main">
                  <strong>{planned ? runTitle(planned) : "ריצה חופשית"}</strong>
                  <span className="muted">{formatDate(r.date)}{r.source && (r.source.startsWith("garmin:") ? " · ⌚ Garmin" : " · ⌚ מהשעון")}{r.metrics?.avgHr && ` · דופק ${r.metrics.avgHr}`}</span>
                </span>
                <span className="log-nums">
                  {r.unmeasured ? <>
                    <span>{r.distanceKm} ק"מ לפי התוכנית</span>
                    <span className="muted">בוצע בלי מדידה · עומס {Math.round(model.runStress.get(r.id)?.tss ?? 0)}</span>
                  </> : <>
                    <span>{r.distanceKm} ק"מ · <bdi dir="ltr">{formatDuration(r.durationSec)}</bdi></span>
                    <span className="muted">
                      <bdi dir="ltr">{formatPace(pace)}</bdi>/ק"מ · עומס {Math.round(model.runStress.get(r.id)?.tss ?? 0)}
                    </span>
                  </>}
                  {r.best && (
                    <span className="muted small">
                      הקטע המהיר: {r.best.distanceKm} ק"מ ב-<bdi dir="ltr">{formatPace(r.best.durationSec / r.best.distanceKm)}</bdi>/ק"מ
                    </span>
                  )}
                </span>
                {verdict && <span className={`badge badge-${verdict}`}>{PACE_VERDICT_LABEL[verdict]}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
