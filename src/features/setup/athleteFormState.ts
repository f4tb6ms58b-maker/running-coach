import { formatDuration, parseDuration } from "../../domain/pace";
import type { Athlete, Experience } from "../../domain/types";

/** Raw values of the general-details form, as typed. */
export interface AthleteFormState {
  name: string;
  age: string;
  weightKg: string;
  heightCm: string;
  experience: Experience;
  /** Kept as it was; weekly km is now set in the plan (the weekly range). */
  currentWeeklyKm: string;
  /** A recent run at full effort: distance (km) and time ("25:30" or "1:52:10"). */
  baseKm: string;
  baseTime: string;
  notes: string;
}

const str = (n?: number) => (n === undefined ? "" : String(n));

export function athleteInitial(athlete?: Athlete | null): AthleteFormState {
  const base = athlete?.baseRun ?? (athlete?.best5kMin ? { distanceKm: 5, timeSec: athlete.best5kMin * 60 } : undefined);
  return {
    name: athlete?.name ?? "",
    age: str(athlete?.age),
    weightKg: str(athlete?.weightKg),
    heightCm: str(athlete?.heightCm),
    experience: athlete?.experience ?? "beginner",
    currentWeeklyKm: str(athlete?.currentWeeklyKm),
    baseKm: base ? String(base.distanceKm) : "",
    baseTime: base ? formatDuration(base.timeSec) : "",
    notes: athlete?.notes ?? "",
  };
}

export function optionalNumber(value: string): number | undefined {
  const n = Number(value);
  return value.trim() !== "" && Number.isFinite(n) && n > 0 ? n : undefined;
}

/** The entered run, or null when both fields are empty; throws a Hebrew message when invalid. */
export function parseBaseRun(km: string, time: string): { distanceKm: number; timeSec: number } | null {
  if (!km.trim() && !time.trim()) return null;
  const distanceKm = Number(km);
  if (!km.trim() || !Number.isFinite(distanceKm) || distanceKm < 1 || distanceKm > 100) throw new Error('ריצה אחרונה: מרחק בין 1 ל-100 ק"מ');
  const timeSec = parseDuration(time);
  if (timeSec === null) throw new Error("ריצה אחרונה: זמן בפורמט דקות:שניות (25:30) או שעות:דקות:שניות (1:52:10)");
  const pace = timeSec / distanceKm;
  if (pace < 150 || pace > 1200) throw new Error("ריצה אחרונה: הזמן לא מתאים למרחק. כדאי לבדוק שוב");
  return { distanceKm: Math.round(distanceKm * 100) / 100, timeSec };
}

export function validateAthlete(s: AthleteFormState): string | null {
  if (!s.name.trim()) return "יש להזין שם";
  if (s.name.trim().length > 60) return "שם עד 60 תווים";
  const km = Number(s.currentWeeklyKm || 0);
  if (!Number.isFinite(km) || km < 0 || km > 300) return 'ק"מ שבועי: מספר בין 0 ל-300';
  try {
    parseBaseRun(s.baseKm, s.baseTime);
  } catch (e) {
    return (e as Error).message;
  }
  if (s.notes.trim().length > 2000) return "הערות עד 2000 תווים";
  return null;
}

export function toAthlete(s: AthleteFormState, id: string): Athlete {
  const baseRun = parseBaseRun(s.baseKm, s.baseTime) ?? undefined;
  return {
    id,
    name: s.name.trim(),
    age: optionalNumber(s.age),
    weightKg: optionalNumber(s.weightKg),
    heightCm: optionalNumber(s.heightCm),
    experience: s.experience,
    currentWeeklyKm: Number(s.currentWeeklyKm || 0),
    baseRun,
    notes: s.notes.trim() || undefined,
  };
}
