import { addDays } from "./dates";
import type { PlannedRun, RunType } from "./types";

const TYPE: Record<RunType, string> = { easy: "ריצה קלה", long: "ריצה ארוכה", tempo: "טמפו", intervals: "אינטרוולים", recovery: "התאוששות" };

export interface CalendarOptions {
  /** Time used for workouts without one, "HH:MM". */
  defaultTime: string;
  /** Minutes before the workout to remind. */
  remindMinutesBefore: number;
  /** Text for each workout's description (e.g. its structure). */
  describe?: (run: PlannedRun) => string;
  /** UTC timestamp for DTSTAMP, "YYYYMMDDTHHMMSSZ". */
  stamp: string;
}

/** RFC 5545 text escaping and 75-octet line folding. */
function esc(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}

/**
 * The plan as a calendar file (.ics) with a reminder before each workout. Importing it into the
 * phone's calendar gives reliable daily reminders, with no server and no app running.
 * Times are "floating" local times, so they stay right in any time zone.
 */
export function planToIcs(runs: PlannedRun[], uidDomain: string, o: CalendarOptions): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//tsaad//running-coach//HE", "CALSCALE:GREGORIAN", "X-WR-CALNAME:אימוני ריצה"];
  for (const run of runs) {
    const [h, m] = (run.time ?? o.defaultTime).split(":").map(Number);
    const startDate = run.date.replace(/-/g, "");
    const minutes = Math.max(20, Math.round(run.distanceKm * 7));
    const endTotal = h * 60 + m + minutes;
    const endDate = addDays(run.date, Math.floor(endTotal / 1440)).replace(/-/g, "");
    const endH = Math.floor((endTotal % 1440) / 60), endM = endTotal % 60;
    const t = (hh: number, mm: number) => `${String(hh).padStart(2, "0")}${String(mm).padStart(2, "0")}00`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${run.id}@${uidDomain}`,
      `DTSTAMP:${o.stamp}`,
      `DTSTART:${startDate}T${t(h, m)}`,
      `DTEND:${endDate}T${t(endH, endM)}`,
      `SUMMARY:${esc(`${TYPE[run.type]} · ${run.distanceKm} ק"מ`)}`,
    );
    const desc = [o.describe?.(run), run.note].filter(Boolean).join("\n");
    if (desc) lines.push(`DESCRIPTION:${esc(desc)}`);
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(`${TYPE[run.type]} היום`)}`, `TRIGGER:-PT${o.remindMinutesBefore}M`, "END:VALARM", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
