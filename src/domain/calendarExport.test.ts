import { describe, expect, it } from "vitest";
import { planToIcs } from "./calendarExport";
import type { PlannedRun } from "./types";

const runs: PlannedRun[] = [
  { id: "w1-r1", date: "2026-12-20", type: "recovery", distanceKm: 5, time: "06:30" },
  { id: "w1-r2", date: "2026-12-22", type: "long", distanceKm: 12, note: "בפארק, עם מים" },
];
const ics = planToIcs(runs, "tsaad.app", { defaultTime: "18:00", remindMinutesBefore: 60, stamp: "20261220T080000Z", describe: () => "חימום; ריצה" });

describe("planToIcs", () => {
  it("is a calendar with one event and one reminder per workout", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(ics).toContain("TRIGGER:-PT60M");
  });
  it("uses the workout's time, or the default", () => {
    expect(ics).toContain("DTSTART:20261220T063000");
    expect(ics).toContain("DTSTART:20261222T180000");
    expect(ics).toContain("DTEND:20261222T192400"); // 12 km ≈ 84 min
  });
  it("escapes text and folds long lines", () => {
    expect(ics).toContain("\\, עם מים");
    expect(ics).toContain("חימום\\; ריצה");
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});
