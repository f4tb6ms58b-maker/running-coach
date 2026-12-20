import { describe, expect, it } from "vitest";
import { athleteInitial, validateAthlete } from "./athleteFormState";

describe("validateAthlete", () => {
  const base = { ...athleteInitial(), name: "דנה", currentWeeklyKm: "20" };
  it("accepts normal details", () => expect(validateAthlete(base)).toBeNull());
  it("matches the server's limits", () => {
    expect(validateAthlete({ ...base, name: "x".repeat(61) })).not.toBeNull();
    expect(validateAthlete({ ...base, currentWeeklyKm: "301" })).not.toBeNull();
    expect(validateAthlete({ ...base, notes: "x".repeat(2001) })).not.toBeNull();
  });
});
