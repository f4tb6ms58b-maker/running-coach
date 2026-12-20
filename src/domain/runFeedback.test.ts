import { describe, expect, it } from "vitest";
import { runFeedback } from "./runFeedback";
import type { CompletedRun, PlannedRun } from "./types";

const range = { fastSecPerKm: 330, slowSecPerKm: 360 }; // 5:30–6:00
const easy: PlannedRun = { id: "p", date: "2026-12-20", type: "recovery", distanceKm: 6 };
const tempo: PlannedRun = { ...easy, type: "quality", session: "tempo" };
const done = (km: number, secPerKm: number, feel?: 1 | 2 | 3 | 4 | 5): CompletedRun => ({ id: "c", date: "2026-12-20", distanceKm: km, durationSec: km * secPerKm, feel });

describe("runFeedback", () => {
  it("praises a run on distance and pace", () => {
    expect(runFeedback(done(6, 345), easy, range, "2026-12-21").tone).toBe("good");
  });
  it("says nothing about pace for a run marked done without numbers", () => {
    const f = runFeedback({ ...done(6, 300), unmeasured: true }, easy, range, "2026-12-21");
    expect(f.tone).toBe("good");
    expect(f.headline).not.toContain("מהר");
  });
  it("warns when an easy run was too fast", () => {
    const f = runFeedback(done(6, 300), easy, range, "2026-12-21");
    expect(f.tone).toBe("warn");
    expect(f.headline).toContain("מהר מדי");
  });
  it("flags a slow quality session, gently when it felt hard", () => {
    expect(runFeedback(done(6, 400), tempo, range, "2026-12-21").tone).toBe("warn");
    expect(runFeedback(done(6, 400, 1), tempo, range, "2026-12-21").tone).toBe("note");
  });
  it("notes a short run with the numbers", () => {
    const f = runFeedback(done(3, 345), easy, range, "2026-12-21");
    expect(f.headline).toContain("3 מתוך 6");
  });
  it("explains a free run", () => {
    expect(runFeedback(done(5, 345), undefined, undefined, "2026-12-21").headline).toContain("חופשית");
  });
});
