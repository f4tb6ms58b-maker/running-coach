/** Pure ISO-date helpers (YYYY-MM-DD), computed in UTC so time zones never shift a day. */

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

/** "8 שבועות ו-3 ימים" until the race, or null. */
export function raceCountdown(today: string, raceDate: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raceDate)) return null;
  const days = daysBetween(today, raceDate);
  if (days < 0) return null;
  if (days === 0) return "היום!";
  const w = Math.floor(days / 7);
  const d = days % 7;
  const weeks = w === 0 ? "" : w === 1 ? "שבוע" : `${w} שבועות`;
  const rest = d === 0 ? "" : d === 1 ? "יום" : `${d} ימים`;
  return [weeks, rest].filter(Boolean).join(" ו-");
}

