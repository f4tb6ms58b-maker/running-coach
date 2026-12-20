import type { PlanSettings, RunType } from "../../domain/types";
import { defaultWeeklyTypes } from "../../domain/weeklyTypes";
import { optionalNumber } from "./athleteFormState";

export interface PlanFormState {
  goalDistanceKm: number;
  goalTimeMin: string;
  weeks: string;
  startDate: string;
  weeklyTypes: RunType[];
}

export function planInitial(today: string, settings?: PlanSettings | null): PlanFormState {
  return {
    goalDistanceKm: settings?.goalDistanceKm ?? 10,
    goalTimeMin: settings?.goalTimeMin ? String(settings.goalTimeMin) : "",
    weeks: String(settings?.weeks ?? 10),
    startDate: settings?.startDate ?? today,
    weeklyTypes: settings?.weeklyTypes ?? defaultWeeklyTypes(3),
  };
}

export function validatePlan(s: PlanFormState): string | null {
  const weeks = Number(s.weeks);
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 52) return "מספר שבועות בין 1 ל-52";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.startDate)) return "יש לבחור תאריך התחלה";
  return null;
}

export function toSettings(s: PlanFormState): PlanSettings {
  return {
    goalDistanceKm: s.goalDistanceKm,
    goalTimeMin: optionalNumber(s.goalTimeMin),
    weeks: Number(s.weeks),
    startDate: s.startDate,
    weeklyTypes: s.weeklyTypes,
  };
}
