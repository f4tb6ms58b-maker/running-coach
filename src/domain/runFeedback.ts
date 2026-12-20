import { compliance } from "./compliance";
import { formatPace, paceSecPerKm } from "./pace";
import { type PaceRange, classifyPace } from "./trainingPaces";
import type { CompletedRun, PlannedRun } from "./types";

export type FeedbackTone = "good" | "note" | "warn";

export interface RunFeedback {
  tone: FeedbackTone;
  /** One plain sentence: how the run went against the plan. */
  headline: string;
  /** What to take from it (optional). */
  tip?: string;
}


/** Turns a logged run into a sentence a runner understands, instead of bare numbers. */
export function runFeedback(done: CompletedRun, planned: PlannedRun | undefined, target: PaceRange | undefined, today: string): RunFeedback {
  if (done.unmeasured) {
    return {
      tone: "good",
      headline: "האימון סומן כבוצע.",
      tip: "בלי מרחק וזמן, העומס נספר לפי התוכנית והכושר לא מתעדכן מהאימון הזה. כדי להוסיף נתונים, מוחקים את התיעוד ומתעדים מחדש.",
    };
  }
  const pace = paceSecPerKm(done.distanceKm, done.durationSec);
  const status = compliance(planned, done, today);
  const verdict = target ? classifyPace(pace, target) : undefined;
  const hard = done.feel !== undefined && done.feel <= 2;

  if (!planned) {
    return { tone: "note", headline: `ריצה חופשית של ${done.distanceKm} ק"מ בקצב ${formatPace(pace)}.`, tip: "היא נספרת בעומס ובכושר, גם בלי להיות בתוכנית." };
  }

  const easyType = planned.type !== "quality";
  const distance =
    status === "complete" ? "עמדת במרחק" : done.distanceKm < planned.distanceKm ? "רצת פחות מהמתוכנן" : "רצת יותר מהמתוכנן";

  if (verdict === "fast" && easyType) {
    return {
      tone: "warn",
      headline: `${distance}, אבל מהר מדי ל${planned.type === "long" ? "ריצה ארוכה" : "ריצת התאוששות"}.`,
      tip: "ריצות קלות בונות סיבולת דווקא כשהן איטיות. כדאי להאט, כך יישאר כוח לאימונים הקשים.",
    };
  }
  if (verdict === "slow" && !easyType) {
    return {
      tone: hard ? "note" : "warn",
      headline: `${distance}, אבל איטי מהקצב היעד.`,
      tip: hard ? "הרגיש קשה: אולי עייפות. כדאי יום קל ושינה טובה לפני האימון הבא." : "באימון הבא נסה להחזיק את קצב היעד בחלקים המהירים.",
    };
  }
  if (status === "complete" && !verdict && !easyType) {
    return {
      tone: "good",
      headline: "השלמת את אימון האיכות במרחק המתוכנן. כל הכבוד!",
      tip: hard ? "הרגיש קשה מאוד? אימון איכות אמור להיות מאתגר אבל לא מרסק. אם זה חוזר, כדאי להאט קצת את החלקים המהירים." : "ביום שאחרי, ריצה קלה באמת: שם הגוף בונה את מה שעבדת עליו.",
    };
  }
  if (status === "complete" && verdict !== "fast" && verdict !== "slow") {
    return {
      tone: "good",
      headline: "עמדת ביעד: מרחק וקצב כמתוכנן. כל הכבוד!",
      tip: hard ? "הרגיש קשה למרות שהקצב נכון. אם זה חוזר, כדאי להוריד קצת עומס." : undefined,
    };
  }
  if (status === "off" || status === "partial") {
    return {
      tone: "note",
      headline: `${distance} (${done.distanceKm} מתוך ${planned.distanceKm} ק"מ).`,
      tip: done.distanceKm < planned.distanceKm ? "זה בסדר לפעמים. אם זה קורה הרבה, אפשר לקצר את האימונים בתוכנית." : "יותר זה לא תמיד טוב יותר: כדאי לשמור על התוכנית כדי לא להיפצע.",
    };
  }
  return { tone: "good", headline: `${distance}.`, tip: verdict === "fast" ? "קצת מהר מהיעד, שים לב לא להגזים." : undefined };
}
