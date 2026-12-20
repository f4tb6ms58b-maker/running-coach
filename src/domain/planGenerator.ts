import { addDays } from "./dates";
import { chooseSessions } from "./qualitySessions";
import type { Athlete, PlanSettings, PlannedRun, RunType, TrainingPlan } from "./types";
import { weeklyVolumes } from "./weeklyVolume";

export const RUN_WEIGHTS: Record<RunType, number> = {
  recovery: 1,
  quality: 1.15,
  long: 1.8,
};

/** Day offsets (0-6) that spread `count` runs as evenly as possible over 7 days. */
export function dayOffsets(count: number): number[] {
  return Array.from({ length: count }, (_, i) => Math.round((i * 7) / count));
}

/** Split a week's km between its runs in proportion to their weights. */
export function splitVolume(weeklyKm: number, types: RunType[]): number[] {
  const total = types.reduce((sum, t) => sum + RUN_WEIGHTS[t], 0);
  return types.map((t) => round1((weeklyKm * RUN_WEIGHTS[t]) / total));
}

/**
 * @param idPrefix makes this build's run ids unique, so runs logged against an earlier
 * plan are not silently re-attached to different workouts after a rebuild.
 */
export function generatePlan(athlete: Athlete, settings: PlanSettings, idPrefix = ""): TrainingPlan {
  const { weeklyTypes, weeks, startDate, goalDistanceKm } = settings;
  const volumes = weeklyVolumes(athlete.currentWeeklyKm, athlete.experience, goalDistanceKm, weeks);
  const offsets = dayOffsets(weeklyTypes.length);
  const sessions = chooseSessions(weeklyTypes, volumes.length, goalDistanceKm, athlete.experience);

  const runs: PlannedRun[] = volumes.flatMap((weekKm, w) => {
    const distances = splitVolume(weekKm, weeklyTypes);
    return weeklyTypes.map((type, i) => {
      const run: PlannedRun = {
        id: `${idPrefix}w${w + 1}-r${i + 1}`,
        date: addDays(startDate, w * 7 + offsets[i]),
        type,
        distanceKm: distances[i],
      };
      const session = sessions[w][i];
      if (session) run.session = session;
      return run;
    });
  });

  return { athleteId: athlete.id, settings, runs };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
