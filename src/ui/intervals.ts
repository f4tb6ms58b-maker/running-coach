import type { IntervalsEvent } from "../domain/intervalsIcu";
import { prefs } from "../storage/storage";

/** The intervals.icu API key lives only on this device (never in the shared page). */
export const intervalsKey = {
  get: () => prefs.get("intervalsKey"),
  set: (key: string | null) => prefs.set("intervalsKey", key?.trim() || null),
};

export type SendResult = { ok: true; count: number } | { ok: false; message: string };

/** Upserts workouts into the intervals.icu calendar; it then syncs them to Garmin Connect. */
export async function sendToIntervals(events: IntervalsEvent[]): Promise<SendResult> {
  const key = intervalsKey.get();
  if (!key) return { ok: false, message: "קודם מחברים את intervals.icu בפרופיל." };
  if ((window as { claude?: unknown }).claude) return { ok: false, message: "מהתצוגה ב-claude.ai אי אפשר לשלוח. באתר עצמו זה עובד." };
  try {
    const res = await fetch("https://intervals.icu/api/v1/athlete/0/events/bulk?upsert=true", {
      method: "POST",
      headers: { Authorization: `Basic ${btoa(`API_KEY:${key}`)}`, "Content-Type": "application/json" },
      body: JSON.stringify(events),
    });
    if (res.status === 401 || res.status === 403) return { ok: false, message: "intervals.icu דחה את המפתח. בודקים שהועתק נכון." };
    if (!res.ok) return { ok: false, message: `intervals.icu החזיר שגיאה (${res.status}).` };
    return { ok: true, count: events.length };
  } catch {
    return { ok: false, message: "החיבור ל-intervals.icu נכשל (אין אינטרנט, או שהדפדפן חסם). אפשר להוריד את הקובץ ולהעלות ידנית." };
  }
}
