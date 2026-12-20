import { describe, expect, it } from "vitest";
import { parseBackup, serializeBackup } from "./backup";

describe("backup", () => {
  const data = {
    athlete: { id: "a", name: "דני", experience: "beginner" as const, currentWeeklyKm: 10 },
    plan: null,
    completed: [{ id: "c", date: "2026-01-01", distanceKm: 5, durationSec: 1800 }],
  };

  it("round-trips", () => {
    expect(parseBackup(serializeBackup(data))).toEqual({ version: 1, ...data });
  });

  it("rejects broken or foreign data", () => {
    expect(() => parseBackup("{oops")).toThrow();
    expect(() => parseBackup(JSON.stringify({ version: 2 }))).toThrow();
    expect(() => parseBackup(JSON.stringify({ version: 1, athlete: null, plan: null, completed: [{}] }))).toThrow();
    expect(() => parseBackup(JSON.stringify({ version: 1, athlete: {}, plan: null, completed: [] }))).toThrow();
  });
});
