import { addDays, raceCountdown } from "../../domain/dates";

export { raceCountdown };
import { formatDuration, parseDuration } from "../../domain/pace";
import { weeksUntil } from "../../domain/planGenerator";
import type { PlanSettings, RunType } from "../../domain/types";
import { defaultWeeklyTypes } from "../../domain/weeklyTypes";
import { MAX_RANGE_SPREAD_KM } from "../../domain/weeklyVolume";

export interface PlanFormState {
  goalDistanceKm: number;
  /** "custom" shows a km field for any other distance. */
  goalCustom: boolean;
  goalKmText: string;
  /** "52:30" or "1:52:10"; empty for no target. */
  goalTime: string;
  weeks: string;
  startDate: string;
  weeklyKmMin: string;
  weeklyKmMax: string;
  /** A specific race: name and date (the plan ends on race day). */
  hasRace: boolean;
  raceName: string;
  raceDate: string;
  weeklyTypes: RunType[];
}

const PRESET_KM = [5, 10, 21.1, 42.2];

export function planInitial(today: string, settings?: PlanSettings | null, currentWeeklyKm = 0): PlanFormState {
  const goal = settings?.goalDistanceKm ?? 10;
  const lo = settings?.weeklyKmMin ?? (currentWeeklyKm > 0 ? Math.round(currentWeeklyKm) : undefined);
  const hi = settings?.weeklyKmMax ?? (lo !== undefined ? lo + MAX_RANGE_SPREAD_KM : undefined);
  return {
    goalDistanceKm: goal,
    goalCustom: !PRESET_KM.includes(goal),
    goalKmText: PRESET_KM.includes(goal) ? "" : String(goal),
    goalTime: settings?.goalTimeMin ? formatDuration(settings.goalTimeMin * 60) : "",
    weeks: String(settings?.weeks ?? 10),
    startDate: settings?.startDate ?? today,
    weeklyKmMin: lo !== undefined ? String(lo) : "",
    weeklyKmMax: hi !== undefined ? String(hi) : "",
    hasRace: !!settings?.raceDate,
    raceName: settings?.raceName ?? "",
    raceDate: settings?.raceDate ?? "",
    weeklyTypes: settings?.weeklyTypes ?? defaultWeeklyTypes(3),
  };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The goal distance in km (the preset, or the typed one). */
export function goalKm(s: PlanFormState): number {
  return s.goalCustom ? Number(s.goalKmText) : s.goalDistanceKm;
}

/** Weeks of the plan: from the race date when there is a race, else as typed. */
export function planWeeks(s: PlanFormState): number {
  if (s.hasRace && DATE.test(s.raceDate) && DATE.test(s.startDate)) return weeksUntil(s.startDate, s.raceDate);
  return Number(s.weeks);
}

export function validatePlan(s: PlanFormState, today?: string): string | null {
  const km = goalKm(s);
  if (!Number.isFinite(km) || km < 1 || km > 250) return 'מרחק המטרה: בין 1 ל-250 ק"מ';
  if (s.goalTime.trim()) {
    const sec = parseDuration(s.goalTime);
    if (sec === null) return "זמן יעד בפורמט 52:30 או 1:52:10";
    const pace = sec / km;
    if (pace < 150 || pace > 1200) return "זמן היעד לא מתאים למרחק. כדאי לבדוק שוב";
  }
  if (!DATE.test(s.startDate)) return "יש לבחור תאריך התחלה";
  if (s.hasRace) {
    if (!s.raceName.trim()) return "יש להזין את שם המרוץ";
    if (s.raceName.trim().length > 60) return "שם המרוץ עד 60 תווים";
    if (!DATE.test(s.raceDate)) return "יש לבחור את תאריך המרוץ";
    if (s.raceDate <= s.startDate) return "תאריך המרוץ צריך להיות אחרי תאריך ההתחלה";
    if (today && s.raceDate < today) return "תאריך המרוץ כבר עבר";
  }
  const weeks = planWeeks(s);
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 52) return s.hasRace ? "המרוץ רחוק מדי: עד 52 שבועות" : "מספר שבועות בין 1 ל-52";
  const lo = Number(s.weeklyKmMin);
  const hi = Number(s.weeklyKmMax);
  if (!s.weeklyKmMin.trim() || !s.weeklyKmMax.trim() || !Number.isFinite(lo) || !Number.isFinite(hi)) return 'יש להזין טווח ק"מ שבועי (מ- ועד)';
  if (lo < 5 || hi > 250) return 'טווח ק"מ שבועי: בין 5 ל-250';
  if (hi < lo) return 'בטווח הק"מ השבועי, "עד" צריך להיות גדול מ"מ-"';
  if (hi - lo > MAX_RANGE_SPREAD_KM) return `הטווח השבועי: עד ${MAX_RANGE_SPREAD_KM} ק"מ הפרש (למשל 30–35)`;
  return null;
}

export function toSettings(s: PlanFormState): PlanSettings {
  const goalSec = s.goalTime.trim() ? parseDuration(s.goalTime) : null;
  const settings: PlanSettings = {
    goalDistanceKm: Math.round(goalKm(s) * 10) / 10,
    goalTimeMin: goalSec ? Math.round((goalSec / 60) * 100) / 100 : undefined,
    weeks: planWeeks(s),
    startDate: s.startDate,
    weeklyKmMin: Number(s.weeklyKmMin),
    weeklyKmMax: Number(s.weeklyKmMax),
    weeklyTypes: s.weeklyTypes,
  };
  if (s.hasRace) {
    settings.raceName = s.raceName.trim();
    settings.raceDate = s.raceDate;
  }
  return settings;
}

/** The last day of the plan, for display. */
export function planEndDate(s: PlanFormState): string | null {
  if (s.hasRace && DATE.test(s.raceDate)) return s.raceDate;
  const w = Number(s.weeks);
  return DATE.test(s.startDate) && Number.isInteger(w) && w > 0 ? addDays(s.startDate, w * 7 - 1) : null;
}
