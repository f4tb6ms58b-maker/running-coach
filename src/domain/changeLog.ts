import { runTitle } from "./qualitySessions";
import type { PlannedRun } from "./types";
const DAYS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];

function day(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `יום ${DAYS[d.getUTCDay()]} ${d.getUTCDate()}.${d.getUTCMonth() + 1}`;
}

/** "the long run of Tue 22.12" */
export function runName(run: PlannedRun): string {
  return `${runTitle(run)} של ${day(run.date)}`;
}

/** A short Hebrew sentence describing what changed in one planned workout (for the shared change log). */
export function describeRunChange(before: PlannedRun, after: PlannedRun): string {
  const parts: string[] = [];
  if (runTitle(before) !== runTitle(after)) parts.push(`סוג: ${runTitle(before)} ← ${runTitle(after)}`);
  if (before.distanceKm !== after.distanceKm) parts.push(`מרחק: ${before.distanceKm} ← ${after.distanceKm} ק"מ`);
  if (before.date !== after.date) parts.push(`הועבר ל${day(after.date)}`);
  if ((before.time ?? "") !== (after.time ?? "")) parts.push(after.time ? `שעה ${after.time}` : "בלי שעה");
  if ((before.note ?? "") !== (after.note ?? "")) parts.push(after.note ? `הערה: ${after.note}` : "הערה נמחקה");
  return parts.length ? `שינה את ה${runName(before)}: ${parts.join(", ")}` : `שמר את ה${runName(before)} בלי שינוי`;
}

export const describeRunAdded = (run: PlannedRun) => `הוסיף ${runTitle(run)} של ${run.distanceKm} ק"מ ב${day(run.date)}`;
export const describeRunRemoved = (run: PlannedRun) => `מחק את ה${runName(run)}`;
