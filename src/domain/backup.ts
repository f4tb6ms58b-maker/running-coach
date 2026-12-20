import type { Athlete, CompletedRun, TrainingPlan } from "./types";

export interface Backup {
  version: 1;
  athlete: Athlete | null;
  plan: TrainingPlan | null;
  completed: CompletedRun[];
}

export function serializeBackup(data: Omit<Backup, "version">): string {
  return JSON.stringify({ version: 1, ...data } satisfies Backup);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** Parse backup text. Throws an Error with a Hebrew message when it is not a valid backup. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("הטקסט אינו גיבוי תקין (JSON שבור)");
  }
  if (!isObj(data) || data.version !== 1) throw new Error("גרסת גיבוי לא מוכרת");
  const { athlete, plan, completed } = data;
  if (athlete !== null && !(isObj(athlete) && typeof athlete.name === "string")) throw new Error("פרטי מתאמן חסרים");
  if (plan !== null && !(isObj(plan) && Array.isArray(plan.runs) && isObj(plan.settings))) throw new Error("התוכנית פגומה");
  if (!Array.isArray(completed) || !completed.every((r) => isObj(r) && typeof r.date === "string" && typeof r.distanceKm === "number")) {
    throw new Error("רשימת הריצות פגומה");
  }
  return data as unknown as Backup;
}
