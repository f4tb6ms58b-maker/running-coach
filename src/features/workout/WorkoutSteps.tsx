import type { Workout, WorkoutStep } from "../../domain/workouts";
import { STEP_LABEL, formatKm } from "../../ui/labels";
import { PaceRangeText } from "../../ui/PaceRangeText";

function StepRow({ step }: { step: WorkoutStep }) {
  return (
    <>
      <span className="step-name">{step.label ?? STEP_LABEL[step.kind]}</span>
      <span>{formatKm(step.distanceKm)}</span>
      <span className="step-pace"><PaceRangeText range={step.pace} /></span>
    </>
  );
}

/** The session as an ordered list; work + recovery repeats are drawn as one bracketed block. */
export function WorkoutSteps({ workout }: { workout: Workout }) {
  const items: (WorkoutStep | WorkoutStep[])[] = [];
  for (const step of workout.steps) {
    const last = items.at(-1);
    if (step.repeat && Array.isArray(last)) last.push(step);
    else items.push(step.repeat ? [step] : step);
  }
  return (
    <ol className="steps">
      {items.map((item, i) =>
        Array.isArray(item) ? (
          <li key={i} className="step-repeat">
            <span className="repeat-count">{item[0].repeat}×</span>
            <ol>
              {item.map((s, j) => (
                <li key={j} className={`step step-${s.kind}`}><StepRow step={s} /></li>
              ))}
            </ol>
          </li>
        ) : (
          <li key={i} className={`step step-${item.kind}`}><StepRow step={item} /></li>
        ),
      )}
    </ol>
  );
}
