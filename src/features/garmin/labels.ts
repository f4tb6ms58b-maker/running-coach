import type { ExportState, GarminConnection } from "../../integrations/garmin/types";

/** What came back from Garmin's consent page (?garmin=… on the way back to the app). */
export const CONNECT_OUTCOME: Record<string, { ok: boolean; text: string }> = {
  connected: { ok: true, text: "Garmin חובר. אימונים שתשלחו יופיעו בלוח השעון, וריצות מהשעון ייכנסו ליומן לבד." },
  denied: { ok: false, text: "החיבור בוטל באתר של Garmin. אפשר לנסות שוב מתי שרוצים." },
  expired: { ok: false, text: "עבר יותר מדי זמן באתר של Garmin. נסו להתחבר שוב." },
  taken: { ok: false, text: "חשבון ה-Garmin הזה כבר מחובר למתאמן אחר. מנתקים אותו שם, ואז מחברים כאן." },
  failed: { ok: false, text: "החיבור ל-Garmin לא הצליח. נסו שוב בעוד רגע." },
};

/** One line on where the connection stands. */
export function connectionLine(c: GarminConnection): string {
  if (c.status === "connected") return "מחובר ✓";
  if (c.status === "token_expired") return "החיבור פג: Garmin מבקשת להתחבר שוב.";
  if (c.status === "error") return "אין גישה למצב החיבור כרגע. נסו לרענן את הדף.";
  if (c.message === "disconnected_in_garmin") return "החיבור נותק מתוך Garmin Connect.";
  return "לא מחובר";
}

/** Permissions the trainee may have unticked on Garmin's consent page, and what they cost. */
export function missingPermissions(c: GarminConnection): string[] {
  if (c.status !== "connected" || !c.permissions) return [];
  const out: string[] = [];
  if (!c.permissions.includes("WORKOUT_IMPORT")) out.push("שליחת אימונים לשעון לא אושרה ב-Garmin.");
  if (!c.permissions.includes("ACTIVITY_EXPORT")) out.push("קבלת ריצות מהשעון לא אושרה ב-Garmin.");
  return out;
}

const EXPORT_ERROR: Record<string, string> = {
  not_connected: "Garmin לא מחובר.",
  no_permission: "Garmin לא מרשה לשלוח אימונים: מתחברים שוב ומאשרים שליחת אימונים.",
  reconnect: "צריך להתחבר שוב ל-Garmin (בפרופיל).",
  garmin_error: "Garmin לא ענתה. נסו שוב בעוד רגע.",
};

export type SendState = "none" | "pending" | "synced" | "outdated" | "failed";

/** Where a planned workout stands on Garmin, given the fingerprint of the workout as it is now. */
export function sendState(e: ExportState | undefined, hash: string): SendState {
  if (!e) return "none";
  if (e.status === "pending") return "pending";
  if (e.status === "failed") return "failed";
  return e.hash === hash ? "synced" : "outdated";
}

export function exportError(e: ExportState | undefined): string {
  return EXPORT_ERROR[e?.error ?? ""] ?? EXPORT_ERROR.garmin_error;
}

/** "לפני 5 דקות" style, for the last sync. */
export function ago(ms: number, now: number): string {
  const min = Math.max(0, Math.round((now - ms) / 60000));
  if (min < 1) return "עכשיו";
  if (min < 60) return `לפני ${min} דק'`;
  const h = Math.round(min / 60);
  if (h < 24) return `לפני ${h === 1 ? "שעה" : `${h} שעות`}`;
  const d = Math.round(h / 24);
  return `לפני ${d === 1 ? "יום" : `${d} ימים`}`;
}
