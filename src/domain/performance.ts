import { addDays, daysBetween } from "./dates";

/** Fitness (chronic load) averages ~6 weeks, fatigue (acute load) ~1 week. */
export const FITNESS_DAYS = 42;
export const FATIGUE_DAYS = 7;

export interface LoadDay {
  date: string;
  tss: number;
  /** Fitness: exponentially weighted 42-day average of daily stress. */
  fitness: number;
  /** Fatigue: exponentially weighted 7-day average of daily stress. */
  fatigue: number;
  /** Form = yesterday's fitness − yesterday's fatigue. Positive = fresh. */
  form: number;
  /** True for days after today, which use planned rather than logged stress. */
  projected: boolean;
}

/** Sum stress per date. */
export function dailyTotals(entries: { date: string; tss: number }[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const e of entries) totals.set(e.date, (totals.get(e.date) ?? 0) + e.tss);
  return totals;
}

/**
 * Day-by-day fitness, fatigue and form from `from` to `to` (inclusive).
 * Up to `today` logged stress counts; after it the plan's stress projects the trend.
 * Today uses logged stress if any, otherwise the planned stress.
 * `seed` is the daily stress the athlete was already absorbing before the series.
 */
export function performanceSeries(opts: {
  actual: Map<string, number>;
  planned: Map<string, number>;
  from: string;
  to: string;
  today: string;
  seed?: number;
}): LoadDay[] {
  const { actual, planned, from, to, today, seed = 0 } = opts;
  let fitness = seed;
  let fatigue = seed;
  const days: LoadDay[] = [];
  const count = daysBetween(from, to);
  for (let i = 0; i <= count; i++) {
    const date = addDays(from, i);
    const projected = date > today || (date === today && !actual.has(date));
    const tss = projected ? (planned.get(date) ?? 0) : (actual.get(date) ?? 0);
    const form = fitness - fatigue;
    fitness += (tss - fitness) / FITNESS_DAYS;
    fatigue += (tss - fatigue) / FATIGUE_DAYS;
    days.push({ date, tss, fitness, fatigue, form, projected });
  }
  return days;
}

export type FormZone = "veryFresh" | "fresh" | "neutral" | "productive" | "overreaching";

/** Where form sits, using the common training-stress-balance bands. */
export function formZone(form: number): FormZone {
  if (form > 15) return "veryFresh";
  if (form > 5) return "fresh";
  if (form >= -10) return "neutral";
  if (form >= -30) return "productive";
  return "overreaching";
}
