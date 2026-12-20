import { LONG_INFO, SESSION_INFO } from "./qualitySessions";
import type { PlannedRun } from "./types";
import { formatPaceRange } from "./pace";
import type { Workout, WorkoutStep, StepKind } from "./workouts";

const STEP_HE: Record<StepKind, string> = {
  warmup: "חימום",
  steady: "ריצה",
  work: "מהיר",
  recover: "ג'וג",
  cooldown: "שחרור",
};

const km = (d: number) => (d < 1 ? `${Math.round(d * 1000)} מ'` : `${Math.round(d * 10) / 10} ק"מ`);
const line = (s: WorkoutStep) => `${s.label ?? STEP_HE[s.kind]} ${km(s.distanceKm)} בקצב ${formatPaceRange(s.pace)}`;

/** Plain-text workout, to paste in a message or type into a watch app by hand. */
export function workoutText(title: string, workout: Workout): string {
  const lines: string[] = [title];
  const steps = workout.steps;
  let n = 1;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (!s.repeat) {
      lines.push(`${n++}. ${line(s)}`);
      continue;
    }
    const block: WorkoutStep[] = [];
    while (i < steps.length && steps[i].repeat === s.repeat) block.push(steps[i++]);
    i--;
    lines.push(`${n++}. ${s.repeat}× (${block.map(line).join(" + ")})`);
  }
  lines.push(`סה"כ ${km(workout.totalKm)} · קצבים בדקות לק"מ`);
  return lines.join("\n");
}

/** File name for the FIT download, ASCII only. */
export function workoutFileName(date: string, type: string): string {
  return `${date}-${type}.fit`;
}

const FIT_NAME: Record<PlannedRun["type"], string> = {
  recovery: "Recovery",
  quality: "Quality",
  long: "Long run",
};

/** The workout's name on the watch (ASCII: watches show it reliably), e.g. "Tempo 8km 22.12". */
export function fitWorkoutName(run: PlannedRun): string {
  const [, m, d] = run.date.split("-");
  const name = run.race
    ? "Race"
    : run.type === "quality" && run.session
    ? SESSION_INFO[run.session].fit
    : run.type === "long" && run.longStyle
    ? LONG_INFO[run.longStyle].fit
    : FIT_NAME[run.type];
  return `${name} ${run.distanceKm}km ${Number(d)}.${Number(m)}`;
}
