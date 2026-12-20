import type { TrainingPaces } from "../domain/trainingPaces";
import { workoutProfile } from "../domain/workoutProfile";
import type { Workout } from "../domain/workouts";

interface Props {
  workout: Workout;
  paces: TrainingPaces;
  /** What the picture shows, for screen readers; none when the text around it already says it. */
  label?: string;
  /** The blocks rise once when the screen opens (Today only). */
  rise?: boolean;
}

/**
 * The workout as an intensity profile, the way coaches sketch a session: each stretch as wide
 * as its distance and as tall as it is hard, coloured by what it is.
 */
export function WorkoutProfile({ workout, paces, label, rise }: Props) {
  const blocks = workoutProfile(workout, paces);
  return (
    <div className={`profile${rise ? " rise" : ""}`} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      {blocks.map((b, i) => (
        <span
          key={i}
          className={`pb pb-${b.kind}`}
          style={{ flexGrow: b.share, height: `${Math.round(b.intensity * 100)}%`, ["--i" as string]: Math.min(i, 24) }}
        />
      ))}
    </div>
  );
}
