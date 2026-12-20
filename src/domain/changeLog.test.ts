import { describe, expect, it } from "vitest";
import { describeRunAdded, describeRunChange, describeRunRemoved } from "./changeLog";
import type { PlannedRun } from "./types";

const run: PlannedRun = { id: "r", date: "2026-12-22", type: "quality", session: "tempo", distanceKm: 5 };

describe("change log sentences", () => {
  it("lists each change", () => {
    const s = describeRunChange(run, { ...run, distanceKm: 7, time: "06:30" });
    expect(s).toBe('שינה את הטמפו רציף של יום ג׳ 22.12: מרחק: 5 ← 7 ק"מ, שעה 06:30');
  });
  it("describes a move", () => {
    expect(describeRunChange(run, { ...run, date: "2026-12-24" })).toContain("הועבר ליום ה׳ 24.12");
  });
  it("describes add and remove", () => {
    expect(describeRunAdded(run)).toBe('הוסיף טמפו רציף של 5 ק"מ ביום ג׳ 22.12');
    expect(describeRunRemoved(run)).toBe("מחק את הטמפו רציף של יום ג׳ 22.12");
  });
});
