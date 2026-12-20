import { addDays, daysBetween } from "./dates";
import { chooseLongStyles, chooseSessions } from "./qualitySessions";
import type { Athlete, PlanSettings, PlannedRun, RunType, TrainingPlan } from "./types";
import { type WeekVolume, legacyVolumes, longRunCapKm, rangeVolumes } from "./weeklyVolume";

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
 * Weights that move with the build: the long run grows from 1.5 to 2.1 times a recovery run,
 * a quality session from 1.0 to 1.3, so both get gradually longer even when weekly km barely
 * changes. The taper shortens the long run again.
 */
export function weekWeights(progress: number, kind: WeekVolume["kind"]): Record<RunType, number> {
  if (kind === "taper") return { recovery: 1, quality: 1, long: 1.5 };
  return { recovery: 1, quality: 1 + 0.3 * progress, long: 1.5 + 0.6 * progress };
}

/**
 * One week's km per run. The long run is capped by the goal (e.g. 22 km for a half marathon);
 * what is over the cap goes to the recovery runs.
 */
export function weekDistances(week: WeekVolume, types: RunType[], goalKm: number): number[] {
  const w = weekWeights(week.progress, week.kind);
  const total = types.reduce((sum, t) => sum + w[t], 0);
  const km = types.map((t) => (week.km * w[t]) / total);
  const cap = longRunCapKm(goalKm);
  let extra = 0;
  types.forEach((t, i) => {
    if (t === "long" && km[i] > cap) {
      extra += km[i] - cap;
      km[i] = cap;
    }
  });
  const takers = types.map((t, i) => (t === "recovery" ? i : -1)).filter((i) => i >= 0);
  const spread = takers.length ? takers : types.map((t, i) => (t === "quality" ? i : -1)).filter((i) => i >= 0);
  for (const i of spread) km[i] += extra / spread.length;
  return km.map(round1);
}

/** Whole or part weeks from the start date up to race day; the last of them is the taper before the race. */
export function weeksUntil(startDate: string, raceDate: string): number {
  return Math.max(1, Math.ceil(daysBetween(startDate, raceDate) / 7));
}

/** The weekly volumes of a plan: the weekly range when set, else the older single-number build. */
export function planVolumes(athlete: Athlete, settings: PlanSettings): WeekVolume[] {
  const { weeklyKmMin: lo, weeklyKmMax: hi, weeks } = settings;
  if (lo !== undefined && hi !== undefined) return rangeVolumes(lo, hi, weeks);
  return legacyVolumes(athlete.currentWeeklyKm, athlete.experience, settings.goalDistanceKm, weeks);
}

/**
 * @param idPrefix makes this build's run ids unique, so runs logged against an earlier
 * plan are not silently re-attached to different workouts after a rebuild.
 */
export function generatePlan(athlete: Athlete, settings: PlanSettings, idPrefix = ""): TrainingPlan {
  const { weeklyTypes, startDate, goalDistanceKm, raceDate } = settings;
  const volumes = planVolumes(athlete, settings);
  const offsets = dayOffsets(weeklyTypes.length);
  const sessions = chooseSessions(weeklyTypes, volumes.length, goalDistanceKm, athlete.experience);
  const longStyles = chooseLongStyles(volumes.length, goalDistanceKm, athlete.experience, volumes.map((v) => v.kind === "recovery"));
  const lastWeek = volumes.length - 1;

  let runs: PlannedRun[] = volumes.flatMap((week, w) => {
    const distances = weekDistances(week, weeklyTypes, goalDistanceKm);
    return weeklyTypes.flatMap((type, i): PlannedRun[] => {
      // Race week: the race replaces the long run.
      if (raceDate && w === lastWeek && type === "long") return [];
      const run: PlannedRun = {
        id: `${idPrefix}w${w + 1}-r${i + 1}`,
        date: addDays(startDate, w * 7 + offsets[i]),
        type,
        distanceKm: distances[i],
      };
      const session = sessions[w][i];
      if (session) run.session = session;
      if (type === "long" && longStyles[w] !== "easy") run.longStyle = longStyles[w];
      return [run];
    });
  });

  if (raceDate) {
    // Nothing on or after race day (or the day before), then the race itself.
    runs = runs.filter((r) => r.date < addDays(raceDate, -1));
    const race: PlannedRun = { id: `${idPrefix}race`, date: raceDate, type: "long", race: true, distanceKm: goalDistanceKm };
    if (settings.raceName) race.note = settings.raceName;
    runs.push(race);
  }

  return { athleteId: athlete.id, settings, runs };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * A rebuilt plan keeps what already happened: runs of the old plan before today (and not
 * before the new start) stay as they were, so logged runs stay attached; the new plan
 * supplies today onwards.
 */
export function rebuildPlan(old: TrainingPlan | null, fresh: TrainingPlan, today: string): TrainingPlan {
  if (!old) return fresh;
  const start = fresh.settings.startDate;
  const past = old.runs.filter((r) => r.date < today && r.date >= start);
  if (past.length === 0) return fresh;
  const ahead = fresh.runs.filter((r) => r.date >= today);
  return { ...fresh, runs: [...past, ...ahead].sort((a, b) => a.date.localeCompare(b.date)) };
}
