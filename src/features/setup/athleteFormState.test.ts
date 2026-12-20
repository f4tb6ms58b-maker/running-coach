import { describe, expect, it } from "vitest";
import { athleteInitial, toAthlete, validateAthlete } from "./athleteFormState";

describe("validateAthlete", () => {
  const base = { ...athleteInitial(), name: "דנה", currentWeeklyKm: "20" };
  it("accepts normal details", () => expect(validateAthlete(base)).toBeNull());
  it("matches the server's limits", () => {
    expect(validateAthlete({ ...base, name: "x".repeat(61) })).not.toBeNull();
    expect(validateAthlete({ ...base, currentWeeklyKm: "301" })).not.toBeNull();
    expect(validateAthlete({ ...base, notes: "x".repeat(2001) })).not.toBeNull();
  });
  it("takes a recent run of any distance, or none", () => {
    expect(validateAthlete({ ...base, baseKm: "10", baseTime: "52:30" })).toBeNull();
    expect(validateAthlete({ ...base, baseKm: "21.1", baseTime: "1:55:00" })).toBeNull();
    expect(validateAthlete({ ...base, baseKm: "10", baseTime: "" })).not.toBeNull();
    expect(validateAthlete({ ...base, baseKm: "10", baseTime: "5:00" })).not.toBeNull();
    expect(toAthlete({ ...base, baseKm: "10", baseTime: "52:30" }, "a").baseRun).toEqual({ distanceKm: 10, timeSec: 3150 });
    expect(toAthlete(base, "a").baseRun).toBeUndefined();
  });
  it("reads an older 5 km time as a recent run", () => {
    const s = athleteInitial({ id: "a", name: "x", experience: "beginner", currentWeeklyKm: 20, best5kMin: 25 });
    expect([s.baseKm, s.baseTime]).toEqual(["5", "25:00"]);
  });
});
