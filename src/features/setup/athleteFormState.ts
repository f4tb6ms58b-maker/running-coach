import type { Athlete, Experience } from "../../domain/types";

/** Raw values of the general-details form, as typed. */
export interface AthleteFormState {
  name: string;
  age: string;
  weightKg: string;
  heightCm: string;
  experience: Experience;
  currentWeeklyKm: string;
  best5kMin: string;
  notes: string;
}

const str = (n?: number) => (n === undefined ? "" : String(n));

export function athleteInitial(athlete?: Athlete | null): AthleteFormState {
  return {
    name: athlete?.name ?? "",
    age: str(athlete?.age),
    weightKg: str(athlete?.weightKg),
    heightCm: str(athlete?.heightCm),
    experience: athlete?.experience ?? "beginner",
    currentWeeklyKm: str(athlete?.currentWeeklyKm),
    best5kMin: str(athlete?.best5kMin),
    notes: athlete?.notes ?? "",
  };
}

export function optionalNumber(value: string): number | undefined {
  const n = Number(value);
  return value.trim() !== "" && Number.isFinite(n) && n > 0 ? n : undefined;
}

export function validateAthlete(s: AthleteFormState): string | null {
  if (!s.name.trim()) return "יש להזין שם";
  if (s.name.trim().length > 60) return "שם עד 60 תווים";
  const km = Number(s.currentWeeklyKm || 0);
  if (!Number.isFinite(km) || km < 0 || km > 300) return 'ק"מ שבועי: מספר בין 0 ל-300';
  if (s.notes.trim().length > 2000) return "הערות עד 2000 תווים";
  return null;
}

export function toAthlete(s: AthleteFormState, id: string): Athlete {
  return {
    id,
    name: s.name.trim(),
    age: optionalNumber(s.age),
    weightKg: optionalNumber(s.weightKg),
    heightCm: optionalNumber(s.heightCm),
    experience: s.experience,
    currentWeeklyKm: Number(s.currentWeeklyKm || 0),
    best5kMin: optionalNumber(s.best5kMin),
    notes: s.notes.trim() || undefined,
  };
}
