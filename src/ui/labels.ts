import type { Compliance } from "../domain/compliance";
import type { EvidenceMethod } from "../domain/fitnessEstimate";
import type { FormZone } from "../domain/performance";
import type { GoalVerdict } from "../domain/raceProjection";
import type { CautionReason, PaceVerdict } from "../domain/trainingPaces";
import { LONG_INFO, SESSION_INFO } from "../domain/qualitySessions";
import type { Experience, Feel, PlannedRun, RunType } from "../domain/types";
import type { StepKind } from "../domain/workouts";

export const RUN_TYPE_LABEL: Record<RunType, string> = {
  recovery: "התאוששות",
  quality: "איכות",
  long: "ארוכה",
};

export const RUN_TYPES: RunType[] = ["recovery", "quality", "long"];

/** A planned run's name: the session for quality runs ("פירמידה"), else the type. */
export { runTitle } from "../domain/qualitySessions";

/** Short name for calendar chips. */
export function runShort(run: Pick<PlannedRun, "type" | "session" | "longStyle" | "race">): string {
  if (run.race) return "🏁 מרוץ";
  if (run.type === "quality" && run.session) return SESSION_INFO[run.session].short;
  if (run.type === "long" && run.longStyle) return LONG_INFO[run.longStyle].short;
  return RUN_TYPE_SHORT[run.type];
}

export const EXPERIENCE_LABEL: Record<Experience, string> = {
  beginner: "מתחיל",
  intermediate: "בינוני",
  advanced: "מתקדם",
};

export const GOAL_OPTIONS: { km: number; label: string }[] = [
  { km: 5, label: '5 ק"מ' },
  { km: 10, label: '10 ק"מ' },
  { km: 21.1, label: "חצי מרתון" },
  { km: 42.2, label: "מרתון" },
];

export const goalLabel = (km: number) => GOAL_OPTIONS.find((g) => g.km === km)?.label ?? `${km} ק"מ`;

export const FEEL_LABEL: Record<Feel, string> = {
  1: "😫 קשה מאוד",
  2: "😕 קשה",
  3: "😐 בסדר",
  4: "🙂 טוב",
  5: "😄 מעולה",
};

export const CAUTION_LABEL: Record<CautionReason, string> = {
  beginner: "מתחיל",
  age: "גיל 50+",
  bmi: "BMI גבוה",
};

export const GOAL_VERDICT_LABEL: Record<GoalVerdict, string> = {
  ambitious: 'שאפתני: מהיר מהצפוי לפי הכושר',
  realistic: "ריאלי לפי הכושר הנוכחי",
  conservative: "שמרני: אפשר לכוון גבוה יותר",
};

export const PACE_VERDICT_LABEL: Record<PaceVerdict, string> = {
  fast: "מהיר מהמומלץ",
  inRange: "בטווח",
  slow: "איטי מהמומלץ",
};

export const EVIDENCE_LABEL: Record<EvidenceMethod, string> = {
  effort: "ריצה",
  tempo: "ריצת טמפו",
  best: "הקטע המהיר בריצה",
};

export const COMPLIANCE_LABEL: Record<Compliance, string> = {
  complete: "בוצע",
  partial: "בוצע חלקית",
  off: "רחוק מהתכנון",
  missed: "הוחמץ",
  planned: "מתוכנן",
  unplanned: "לא מתוכנן",
};

export const COMPLIANCE_ICON: Record<Compliance, string> = {
  complete: "✓",
  partial: "◐",
  off: "!",
  missed: "✕",
  planned: "",
  unplanned: "+",
};

export const FORM_ZONE: Record<FormZone, { title: string; hint: string }> = {
  veryFresh: { title: "רענן מאוד", hint: "הרבה מנוחה. טוב ליום מרוץ, אבל לאורך זמן הכושר יורד." },
  fresh: { title: "רענן", hint: "מוכן לאימון איכות או למרוץ." },
  neutral: { title: "מאוזן", hint: "עומס שגרתי, הגוף מתאושש בקצב." },
  productive: { title: "בבנייה", hint: "עומס שבונה כושר. לשמור על שינה, אוכל ונוחות בריצות הקלות." },
  overreaching: { title: "עומס יתר", hint: "סיכון לפציעה. כדאי להוריד עומס לכמה ימים." },
};

export const STEP_LABEL: Record<StepKind, string> = {
  warmup: "חימום",
  steady: "ריצה רציפה",
  work: "עבודה",
  recover: "ג'וג התאוששות",
  cooldown: "שחרור",
};

export const DAY_LETTERS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];

export function formatKm(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} מ'` : `${Math.round(km * 10) / 10} ק"מ`;
}

const dateFmt = new Intl.DateTimeFormat("he-IL", { weekday: "short", day: "numeric", month: "numeric" });
const longDateFmt = new Intl.DateTimeFormat("he-IL", { weekday: "long", day: "numeric", month: "long" });

export function formatDate(iso: string): string {
  return dateFmt.format(new Date(`${iso}T12:00:00`));
}

export function formatLongDate(iso: string): string {
  return longDateFmt.format(new Date(`${iso}T12:00:00`));
}

/** "2026-12-05" -> "5.12" */
export function formatShortDate(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(d)}.${Number(m)}`;
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const RUN_TYPE_SHORT: Record<RunType, string> = {
  recovery: "התאוש׳",
  quality: "איכות",
  long: "ארוכה",
};
