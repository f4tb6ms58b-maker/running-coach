import { completionsByPlannedId } from "./compliance";
import { addDays } from "./dates";
import { type FitnessEstimate, estimateFitness } from "./fitnessEstimate";
import { type LoadDay, dailyTotals, performanceSeries } from "./performance";
import { type RacePrediction, predictRaces } from "./raceProjection";
import { type Stress, plannedStress, runStress, thresholdPaceSec } from "./stress";
import { recentWeeklyKm } from "./trainingLoad";
import { type TrainingPaces, recommendedPaces } from "./trainingPaces";
import type { Athlete, CompletedRun, TrainingPlan } from "./types";

export type PlannedStress = Stress & { durationSec: number };

/** Everything the screens show, derived from the stored data in one place. */
export interface CoachModel {
  today: string;
  fitness: FitnessEstimate;
  paces: TrainingPaces;
  predictions: RacePrediction[];
  thresholdSec: number;
  doneByPlanned: Map<string, CompletedRun>;
  /** Stress of each logged run, by completed-run id. */
  runStress: Map<string, Stress>;
  /** Expected duration and stress of each planned run, by planned-run id. */
  plannedStress: Map<string, PlannedStress>;
  series: LoadDay[];
  /** The load values for today. */
  load: LoadDay | undefined;
  /** Date of the last planned run (race week ends here). */
  endDate: string;
}

export function buildCoachModel(
  athlete: Athlete,
  plan: TrainingPlan,
  completed: CompletedRun[],
  today: string,
): CoachModel {
  const fitness = estimateFitness(athlete, completed, plan.runs, today);
  const paces = recommendedPaces(athlete, fitness, plan.settings.goalDistanceKm);
  const weeklyKm = Math.max(athlete.currentWeeklyKm, recentWeeklyKm(completed, today));
  const thresholdSec = thresholdPaceSec(fitness.vdot);

  const stressByRun = new Map(completed.map((r) => [r.id, runStress(r.distanceKm, r.durationSec, thresholdSec)]));
  const stressByPlanned = new Map(plan.runs.map((r) => [r.id, plannedStress(r, fitness.vdot)]));

  const endDate = plan.runs.length ? plan.runs[plan.runs.length - 1].date : plan.settings.startDate;
  const firstLog = completed.reduce((min, r) => (r.date < min ? r.date : min), plan.settings.startDate);
  const from = addDays(firstLog < plan.settings.startDate ? firstLog : plan.settings.startDate, -1);
  const to = endDate > today ? endDate : today;
  // The load the athlete already carries: their current weekly km, run easy, spread over 7 days.
  const seed = plannedStress({ type: "recovery", distanceKm: athlete.currentWeeklyKm / 7 }, fitness.baselineVdot).tss;

  const series = performanceSeries({
    actual: dailyTotals(completed.map((r) => ({ date: r.date, tss: stressByRun.get(r.id)!.tss }))),
    planned: dailyTotals(plan.runs.map((r) => ({ date: r.date, tss: stressByPlanned.get(r.id)!.tss }))),
    from,
    to,
    today,
    seed,
  });

  return {
    today,
    fitness,
    paces,
    predictions: predictRaces(fitness.vdot, weeklyKm),
    thresholdSec,
    doneByPlanned: completionsByPlannedId(completed),
    runStress: stressByRun,
    plannedStress: stressByPlanned,
    series,
    load: series.find((d) => d.date === today),
    endDate,
  };
}
