import { addDays, daysBetween } from "./dates";
import { chooseLongStyles, chooseSessions } from "./qualitySessions";
import { recommendedPaces } from "./trainingPaces";
import type { Athlete, PlanSettings, PlannedRun, RunType, TrainingPlan } from "./types";
import {
  SINGLE_RUN_SPIKE, type WeekVolume, legacyVolumes, longRunCapKm, longRunMaxMin, longRunShare, rangeVolumes, recoveryEvery,
} from "./weeklyVolume";
import { longWorkCapKm, sessionWorkCapKm } from "./workouts";

/**
 * Bumped whenever the plan-building rules change in a way that should reach existing plans.
 * 2: research-based jump, long-run, hard-work, taper and phase rules.
 */
export const PLAN_RULES_VERSION = 2;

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
 * changes. The taper shortens the long run again, and a lighter week cuts the long run back
 * more than the rest (by about a third rather than a fifth).
 */
export function weekWeights(progress: number, kind: WeekVolume["kind"]): Record<RunType, number> {
  if (kind === "taper") return { recovery: 1, quality: 1, long: 1.5 };
  if (kind === "recovery") return { recovery: 1, quality: 1 + 0.3 * progress, long: 1.5 };
  return { recovery: 1, quality: 1 + 0.3 * progress, long: 1.5 + 0.6 * progress };
}

/**
 * One week's km per run. The long run is capped by the goal (e.g. 22 km for a half marathon),
 * by its share of the week (longRunShare) and by `longCapKm` (time and the 30-day jump, set by
 * the plan); what is over the cap goes to the recovery runs, none of which becomes longer than
 * the long run itself (whatever would is dropped, so a capped week is a little lighter).
 */
export function weekDistances(week: WeekVolume, types: RunType[], goalKm: number, longCapKm = Infinity): number[] {
  const w = weekWeights(week.progress, week.kind);
  const total = types.reduce((sum, t) => sum + w[t], 0);
  const km = types.map((t) => (week.km * w[t]) / total);
  const cap = Math.min(longRunCapKm(goalKm), longCapKm, types.length > 1 ? week.km * longRunShare(types.length) : Infinity);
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
  const long = types.indexOf("long");
  if (long >= 0) types.forEach((t, i) => { if (t !== "long") km[i] = Math.min(km[i], km[long]); });
  return km.map(round1);
}

/** Whole or part weeks from the start date up to race day; the last of them is the taper before the race. */
/**
 * Most of the week stays easy: at most this share of its km is run at marathon pace or
 * faster. Recreational runners did best on a pyramidal mix with about 75–80% easy
 * (Rosenblat 2025; Muñoz 2014), and Daniels caps marathon pace at 20% of the week.
 */
export const HARD_SHARE = 0.2;

/** Below this, a hard part is not worth running as one; the long run goes back to easy instead. */
const MIN_HARD_KM = 2;

/**
 * Shrink the week's hard-work caps together so they fit HARD_SHARE of the km actually planned
 * (strides are left alone). When the share would leave a part under MIN_HARD_KM, the long run
 * becomes easy and the quality session keeps the budget.
 */
export function fitHardBudget(runs: PlannedRun[]): void {
  const budget = Math.max(3, runs.reduce((s, r) => s + r.distanceKm, 0) * HARD_SHARE);
  const hard = runs.filter((r) => r.maxWorkKm !== undefined && r.session !== "strides");
  const sum = hard.reduce((s, r) => s + r.maxWorkKm!, 0);
  if (sum <= budget) return;
  const long = hard.find((r) => r.type === "long");
  if (long && hard.length > 1 && hard.some((r) => (r.maxWorkKm! * budget) / sum < MIN_HARD_KM)) {
    delete long.longStyle;
    delete long.maxWorkKm;
    return fitHardBudget(runs);
  }
  for (const r of hard) r.maxWorkKm = round1(Math.max(1.2, (r.maxWorkKm! * budget) / sum));
}

export function weeksUntil(startDate: string, raceDate: string): number {
  return Math.max(1, Math.ceil(daysBetween(startDate, raceDate) / 7));
}

/** The weekly volumes of a plan: the weekly range when set, else the older single-number build. */
export function planVolumes(athlete: Athlete, settings: PlanSettings): WeekVolume[] {
  const { weeklyKmMin: lo, weeklyKmMax: hi, weeks, goalDistanceKm } = settings;
  const every = recoveryEvery(athlete);
  if (lo !== undefined && hi !== undefined) return rangeVolumes(lo, hi, weeks, goalDistanceKm, every);
  return legacyVolumes(athlete.currentWeeklyKm, athlete.experience, goalDistanceKm, weeks, every);
}

/** The long run's time cap in km, at the middle of this runner's long-run pace. */
export function longRunTimeCapKm(athlete: Athlete, goalDistanceKm: number): number {
  const long = recommendedPaces(athlete).zones.long;
  return (longRunMaxMin(goalDistanceKm) * 60) / ((long.fastSecPerKm + long.slowSecPerKm) / 2);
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
  const timeCap = longRunTimeCapKm(athlete, goalDistanceKm);
  /** The longest run of each week so far, for the 30-day jump rule. */
  const longest: number[] = [];

  let runs: PlannedRun[] = volumes.flatMap((week, w) => {
    const recent = longest.slice(Math.max(0, w - 4));
    const spikeCap = recent.length ? Math.max(...recent) * SINGLE_RUN_SPIKE : Infinity;
    const distances = weekDistances(week, weeklyTypes, goalDistanceKm, Math.min(timeCap, spikeCap));
    longest.push(Math.max(...distances));
    /** The km actually placed this week (the long-run caps can leave it under the plan's volume). */
    const placedKm = distances.reduce((a, b) => a + b, 0);
    const weekRuns = weeklyTypes.flatMap((type, i): PlannedRun[] => {
      // Race week: the race replaces the long run.
      if (raceDate && w === lastWeek && type === "long") return [];
      const run: PlannedRun = {
        id: `${idPrefix}w${w + 1}-r${i + 1}`,
        date: addDays(startDate, w * 7 + offsets[i]),
        type,
        distanceKm: distances[i],
      };
      const session = sessions[w][i];
      if (session) {
        run.session = session;
        run.maxWorkKm = sessionWorkCapKm(session, placedKm, goalDistanceKm);
      }
      if (type === "long" && longStyles[w] !== "easy") {
        run.longStyle = longStyles[w];
        run.maxWorkKm = longWorkCapKm(placedKm);
      }
      return [run];
    });
    fitHardBudget(weekRuns);
    return weekRuns;
  });

  if (raceDate) {
    // Nothing on or after race day (or the day before), then the race itself.
    runs = runs.filter((r) => r.date < addDays(raceDate, -1));
    const race: PlannedRun = { id: `${idPrefix}race`, date: raceDate, type: "long", race: true, distanceKm: goalDistanceKm };
    if (settings.raceName) race.note = settings.raceName;
    runs.push(race);
  }

  return { athleteId: athlete.id, settings: { ...settings, rulesVersion: PLAN_RULES_VERSION }, runs };
}

/** Ids the generator makes ("w3-r2", "race", with or without a build prefix); anything else was added by hand. */
const GENERATED_ID = /(^|-)(w\d+-r\d+|race)$/;

/**
 * An existing plan rebuilt under the current rules, or null when it already follows them (or
 * has nothing left to change). What already happened stays; from today on the plan is built
 * again from its own settings. Workouts added by hand, and ones already logged, are kept
 * (a logged one replaces the generated workout on its day); edits to generated workouts ahead
 * are replaced.
 */
export function upgradePlan(athlete: Athlete, plan: TrainingPlan, completed: { plannedRunId?: string }[], today: string, idPrefix = ""): TrainingPlan | null {
  if ((plan.settings.rulesVersion ?? 1) >= PLAN_RULES_VERSION) return null;
  const stamped = { ...plan, settings: { ...plan.settings, rulesVersion: PLAN_RULES_VERSION } };
  if (!plan.runs.some((r) => r.date >= today)) return stamped; // finished: nothing ahead to rebuild
  const rebuilt = rebuildPlan(plan, generatePlan(athlete, plan.settings, idPrefix), today);
  const logged = new Set(completed.map((c) => c.plannedRunId));
  const keep = plan.runs.filter((r) => r.date >= today && (!GENERATED_ID.test(r.id) || logged.has(r.id)));
  const takenDays = new Set(keep.filter((r) => logged.has(r.id)).map((r) => r.date));
  const runs = [...rebuilt.runs.filter((r) => !(r.date >= today && takenDays.has(r.date))), ...keep]
    .filter((r, i, all) => all.findIndex((x) => x.id === r.id) === i)
    .sort((a, b) => a.date.localeCompare(b.date));
  return { ...rebuilt, runs };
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
