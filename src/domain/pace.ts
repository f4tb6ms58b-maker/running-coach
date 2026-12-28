/** Pace in seconds per km. Returns 0 for a zero/invalid distance. */
export function paceSecPerKm(distanceKm: number, durationSec: number): number {
  if (!(distanceKm > 0) || !(durationSec > 0)) return 0;
  return durationSec / distanceKm;
}

/** 330 -> "5:30" (min/km). */
export function formatPace(secPerKm: number): string {
  if (!(secPerKm > 0)) return "–";
  const total = Math.round(secPerKm);
  return `${Math.floor(total / 60)}:${pad(total % 60)}`;
}

/** 1530 -> "25:30", 3930 -> "1:05:30". */
export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** "25:30" / "1:05:30" / "25" (minutes) -> seconds. Returns null when invalid. */
export function parseDuration(text: string): number | null {
  const parts = text.trim().split(":");
  if (parts.length === 0 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.length > 1 && nums.slice(1).some((n) => n >= 60)) return null;
  const sec =
    nums.length === 1 ? nums[0] * 60
    : nums.length === 2 ? nums[0] * 60 + nums[1]
    : nums[0] * 3600 + nums[1] * 60 + nums[2];
  return sec > 0 ? sec : null;
}

/**
 * Adds the colons while a time is typed, because phone number pads have none: "3215" -> "32:15",
 * "15210" -> "1:52:10". Text whose parts are already at most two digits is left as typed.
 */
export function maskDuration(text: string): string {
  if (!/^[\d:]*$/.test(text) || text.split(":").every((p) => p.length <= 2)) return text;
  const digits = text.replace(/:/g, "").slice(0, 6);
  const parts: string[] = [];
  for (let end = digits.length; end > 0; end -= 2) parts.unshift(digits.slice(Math.max(0, end - 2), end));
  return parts.join(":");
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** { fast: 370, slow: 400 } -> "6:10–6:40" */
export function formatPaceRange(range: { fastSecPerKm: number; slowSecPerKm: number }): string {
  return `${formatPace(range.fastSecPerKm)}–${formatPace(range.slowSecPerKm)}`;
}
