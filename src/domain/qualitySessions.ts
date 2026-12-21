import type { Experience, LongStyle, PlannedRun, QualitySession, RunType, TrainingPlan } from "./types";
import { taperFactors } from "./weeklyVolume";

export type PaceZone = "recovery" | "easy" | "long" | "marathon" | "threshold" | "interval" | "repetition" | "race";

export interface SessionInfo {
  /** Hebrew name, e.g. "טמפו רציף". */
  label: string;
  /** Up to ~7 characters, for calendar chips. */
  short: string;
  /** One sentence: what it trains and why. */
  about: string;
  /** ASCII name for the watch. */
  fit: string;
  /** The pace zone of the hard part. */
  zone: PaceZone;
}

export const SESSION_INFO: Record<QualitySession, SessionInfo> = {
  strides: { label: "קלה + האצות", short: "האצות", fit: "Strides", zone: "repetition", about: "ריצה קלה ובסופה האצות קצרות: משפר טכניקה ומהירות רגליים בלי עייפות." },
  fartlek: { label: "פארטלק", short: "פארטלק", fit: "Fartlek", zone: "threshold", about: "משחק מהירות: קטעים מהירים לסירוגין עם ריצה רגועה. כניסה עדינה לעבודה מהירה." },
  hills: { label: "עליות", short: "עליות", fit: "Hills", zone: "interval", about: "חזרות בעלייה במאמץ חזק: כוח ברגליים ושיפור הצעד, עם פחות עומס על המפרקים." },
  progression: { label: "ריצה מדורגת", short: "מדורגת", fit: "Progression", zone: "threshold", about: "מתחילים קל ומסיימים בקצב סף: מלמד לרוץ מהר כשעייפים." },
  tempo: { label: "טמפו רציף", short: "טמפו", fit: "Tempo", zone: "threshold", about: "קטע רציף בקצב סף, 'נוח-קשה': מעלה את הקצב שאפשר להחזיק לאורך זמן." },
  cruise: { label: "קרוז (טמפו בחלקים)", short: "קרוז", fit: "Cruise", zone: "threshold", about: "טמפו בחלקים עם הפסקות קצרות: יותר זמן בקצב סף מאשר בקטע אחד." },
  "vo2-1k": { label: "אינטרוולים 1000 מ׳", short: "1000", fit: "1000s", zone: "interval", about: "חזרות של 1 ק\"מ בקצב 5 ק\"מ: מגדיל את הצריכה המרבית של חמצן (VO2max)." },
  "vo2-800": { label: "אינטרוולים 800 מ׳", short: "800", fit: "800s", zone: "interval", about: "חזרות של 800 מ׳ בקצב 5 ק\"מ: אותה מטרה כמו 1000, עם חזרות קצרות וחדות יותר." },
  ladder: { label: "פירמידה", short: "פירמידה", fit: "Pyramid", zone: "interval", about: "חזרות שמתארכות ואז מתקצרות (400-800-1200...): עבודת VO2max מגוונת." },
  speed: { label: "400 מ׳ מהירים", short: "400", fit: "400s", zone: "repetition", about: "חזרות קצרות ומהירות עם מנוחה מלאה: כלכלת ריצה ומהירות." },
  "race-pace": { label: "קצב מרוץ", short: "מרוץ", fit: "Race pace", zone: "race", about: "עבודה בקצב של מרוץ היעד: הגוף והראש מתרגלים את הקצב של יום התחרות." },
};

export const QUALITY_SESSIONS = Object.keys(SESSION_INFO) as QualitySession[];

export const LONG_INFO: Record<LongStyle, Omit<SessionInfo, "zone">> = {
  easy: { label: "ריצה ארוכה", short: "ארוכה", fit: "Long run", about: "ריצה ארוכה בקצב שיחה: בונה סיבולת, ומרגילה את הגוף ואת הראש לזמן על הרגליים." },
  "fast-finish": { label: "ארוכה + סיום מהיר", short: "ארוכה+", fit: "Long fast finish", about: "רוב הריצה קלה, והקילומטרים האחרונים בקצב מרתון: מלמד לשמור על קצב כשהרגליים עייפות." },
  steady: { label: "ארוכה עם קטע יציב", short: "יציבה", fit: "Long steady", about: "באמצע הריצה קטע ארוך בקצב מרתון: סיבולת בקצב גבוה מהקצב הקל, בלי להגיע לסף." },
  "race-blocks": { label: "ארוכה עם קצב מרוץ", short: "בלוקים", fit: "Long race pace", about: "בתוך הריצה הארוכה קטעים בקצב של מרוץ היעד: מתרגלים את הקצב על רגליים עייפות, כמו בסוף המרוץ." },
};

export const LONG_STYLES = Object.keys(LONG_INFO) as LongStyle[];

/** Hebrew name of a planned run: the session for quality runs, the style for long runs. */
const TYPE_HE: Record<RunType, string> = { recovery: "ריצת התאוששות", quality: "אימון איכות", long: "ריצה ארוכה" };
export function runTitle(run: Pick<PlannedRun, "type" | "session" | "longStyle" | "race">): string {
  if (run.race) return "🏁 יום המרוץ";
  if (run.type === "quality" && run.session) return SESSION_INFO[run.session].label;
  if (run.type === "long" && run.longStyle) return LONG_INFO[run.longStyle].label;
  return TYPE_HE[run.type];
}

export type Phase = "base" | "build" | "peak" | "taper";

/**
 * Phase of each week, general to specific (Daniels; Canova's "funnel"):
 * - base: about a fifth of a long plan (12+ weeks), up to 3 weeks of a short one; beginners
 *   get at least 4 weeks of it on plans of 10+ weeks, before any structured intervals;
 * - peak (race-specific): the ~30% of weeks before the taper, 2–6 weeks;
 * - taper: matches the volume taper (taperFactors), 1–3 weeks by goal and plan length;
 * - build: what is left between base and peak. Short plans lose build weeks first.
 */
export function weekPhases(weeks: number, goalKm: number, experience: Experience = "intermediate"): Phase[] {
  const taper = taperFactors(weeks, goalKm).length;
  let base = weeks < 4 ? 0 : weeks < 12 ? Math.min(3, Math.max(1, Math.round(weeks * 0.3))) : Math.round(weeks * 0.22);
  if (experience === "beginner" && weeks >= 10) base = Math.max(base, 4);
  const specific = weeks < 4 ? 1 : Math.max(2, Math.min(6, Math.round(weeks * 0.3)));
  const peakFrom = Math.max(base, weeks - taper - specific);
  return Array.from({ length: weeks }, (_, w) =>
    w >= weeks - taper ? "taper" : w < base ? "base" : w >= peakFrom ? "peak" : "build",
  );
}

/**
 * The order sessions come up in each phase. Lists alternate threshold-type and VO2max-type
 * work, so two quality runs in one week are of different kinds.
 */
export function phaseRotation(phase: Phase, goalKm: number, experience: Experience): QualitySession[] {
  const beginner = experience === "beginner";
  switch (phase) {
    case "base":
      // Beginners: strides and short hills before anything continuous at a hard effort.
      return beginner ? ["strides", "hills", "strides", "fartlek"] : ["strides", "fartlek", "hills", "progression"];
    case "build":
      return beginner
        ? ["tempo", "fartlek", "cruise", "vo2-800", "progression", "hills"]
        : ["tempo", "vo2-1k", "cruise", "ladder", "progression", "vo2-800", "hills"];
    case "peak":
      if (goalKm >= 21) return ["race-pace", "cruise", "progression", "vo2-1k", "tempo", "race-pace"];
      return beginner
        ? ["race-pace", "vo2-800", "tempo", "fartlek"]
        : ["vo2-800", "race-pace", "speed", "cruise", "vo2-1k", "race-pace", "ladder"];
    case "taper":
      return ["race-pace", "strides"];
  }
}

/**
 * One session per quality slot, week by week. Each phase walks its own rotation, so the
 * sessions change from week to week and come back only after the whole list.
 */
export function chooseSessions(weeklyTypes: RunType[], weeks: number, goalKm: number, experience: Experience): (QualitySession | undefined)[][] {
  const phases = weekPhases(weeks, goalKm, experience);
  const next: Partial<Record<Phase, number>> = {};
  return phases.map((phase) => {
    const list = phaseRotation(phase, goalKm, experience);
    return weeklyTypes.map((t) => {
      if (t !== "quality") return undefined;
      const i = next[phase] ?? 0;
      next[phase] = i + 1;
      return list[i % list.length];
    });
  });
}

/**
 * The long run's style in each phase. Base weeks are mostly easy; build adds a fast finish
 * and a steady block; the peak brings race pace into the long run (half marathon and up).
 * Beginners get more easy long runs. The taper is easy.
 */
export function longRotation(phase: Phase, goalKm: number, experience: Experience): LongStyle[] {
  const beginner = experience === "beginner";
  switch (phase) {
    case "base":
      return beginner ? ["easy"] : ["easy", "easy", "fast-finish"];
    case "build":
      return beginner ? ["easy", "fast-finish", "easy"] : ["easy", "fast-finish", "easy", "steady"];
    case "peak":
      if (goalKm >= 21) return beginner ? ["easy", "race-blocks", "easy", "fast-finish"] : ["race-blocks", "easy", "fast-finish", "race-blocks", "steady"];
      return beginner ? ["easy", "fast-finish"] : ["steady", "easy", "fast-finish"];
    case "taper":
      return ["easy"];
  }
}

/** One style per week for the long run; lighter weeks keep it easy and do not advance the rotation. */
export function chooseLongStyles(weeks: number, goalKm: number, experience: Experience, lighter: boolean[] = []): LongStyle[] {
  const phases = weekPhases(weeks, goalKm, experience);
  const next: Partial<Record<Phase, number>> = {};
  return phases.map((phase, w) => {
    if (lighter[w]) return "easy";
    const list = longRotation(phase, goalKm, experience);
    const i = next[phase] ?? 0;
    next[phase] = i + 1;
    return list[i % list.length];
  });
}

type LegacyType = "easy" | "tempo" | "intervals";

/**
 * Plans saved before the three-type scheme used easy/tempo/intervals. Read them as the new
 * types so old shared pages keep working: easy → recovery, tempo → quality (tempo),
 * intervals → quality (1000 m).
 */
export function normalizeRun<T extends PlannedRun>(run: T): T {
  const t = run.type as RunType | LegacyType;
  if (t === "easy") return { ...run, type: "recovery" };
  if (t === "tempo") return { ...run, type: "quality", session: run.session ?? "tempo" };
  if (t === "intervals") return { ...run, type: "quality", session: run.session ?? "vo2-1k" };
  if (t === "quality" && !run.session) return { ...run, session: "tempo" };
  return run;
}

export function normalizeType(t: RunType | LegacyType): RunType {
  return t === "easy" ? "recovery" : t === "tempo" || t === "intervals" ? "quality" : t;
}

/** A whole plan read with the new run types (see normalizeRun). */
export function normalizePlan(plan: TrainingPlan): TrainingPlan {
  return {
    ...plan,
    settings: { ...plan.settings, weeklyTypes: plan.settings.weeklyTypes.map((t) => normalizeType(t as RunType | LegacyType)) },
    runs: plan.runs.map(normalizeRun),
  };
}
