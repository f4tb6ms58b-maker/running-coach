import type { PlannedRun } from "./types";

/** Standard base64 without browser APIs (domain code stays platform-free). */
export function toBase64(bytes: Uint8Array): string {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b = 0, c = 0] = [bytes[i], bytes[i + 1], bytes[i + 2]];
    const n = (a << 16) | (b << 8) | c;
    out += abc[(n >> 18) & 63] + abc[(n >> 12) & 63] + (i + 1 < bytes.length ? abc[(n >> 6) & 63] : "=") + (i + 2 < bytes.length ? abc[n & 63] : "=");
  }
  return out;
}

export interface IntervalsEvent {
  category: "WORKOUT";
  start_date_local: string;
  type: "Run";
  name: string;
  filename: string;
  file_contents_base64: string;
  external_id: string;
  description?: string;
}

/**
 * One planned workout as an intervals.icu calendar event (POST /api/v1/athlete/0/events/bulk?upsert=true).
 * external_id = our run id, so sending again updates the same event instead of duplicating it.
 */
export function intervalsEvent(run: PlannedRun, name: string, fit: Uint8Array): IntervalsEvent {
  return {
    category: "WORKOUT",
    start_date_local: `${run.date}T${run.time ?? "00:00"}:00`,
    type: "Run",
    name,
    filename: `${run.date}-${run.type}.fit`,
    file_contents_base64: toBase64(fit),
    external_id: `tsaad-${run.id}`,
    ...(run.note ? { description: run.note } : {}),
  };
}
