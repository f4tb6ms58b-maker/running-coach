import { describe, expect, it } from "vitest";
import { bestStretch, fromIntervals, parseFit, parseGpx, parseTcx } from "./activityFiles";
import { planImport } from "./runImport";
import type { CompletedRun, PlannedRun } from "./types";

/** A 12 km run: 4 km at 6:00, 5 km at 4:30, 3 km at 6:00; a point every 10 seconds. */
function track() {
  const pts: { t: number; m: number }[] = [];
  let t = 0;
  let m = 0;
  while (m < 12000) {
    pts.push({ t, m });
    const pace = m >= 4000 && m < 9000 ? 270 : 360;
    m += (10 * 1000) / pace;
    t += 10;
  }
  pts.push({ t, m: 12000 });
  return pts;
}

/** Minimal FIT activity: record and session messages (little-endian). */
function fitFile(start: number, pts: { t: number; m: number }[], sport = 1): Uint8Array {
  const out: number[] = [];
  const u32 = (v: number) => out.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff);
  // definition: local 0 = record (253 timestamp, 5 distance)
  out.push(0x40, 0, 0, 20, 0, 2, 253, 4, 0x86, 5, 4, 0x86);
  for (const p of pts) {
    out.push(0x00);
    u32(start + Math.round(p.t));
    u32(Math.round(p.m * 100));
  }
  // definition: local 1 = session (2 start, 7 timer ms, 9 distance cm, 5 sport)
  out.push(0x41, 0, 0, 18, 0, 4, 2, 4, 0x86, 7, 4, 0x86, 9, 4, 0x86, 5, 1, 0);
  out.push(0x01);
  u32(start);
  u32(Math.round(pts.at(-1)!.t * 1000));
  u32(1200000);
  out.push(sport);
  const header = [14, 0x10, 0, 0, out.length & 0xff, (out.length >> 8) & 0xff, (out.length >> 16) & 0xff, 0, 0x2e, 0x46, 0x49, 0x54, 0, 0];
  return new Uint8Array([...header, ...out, 0, 0]);
}

describe("watch files", () => {
  // 2027-01-10 07:00 UTC in FIT time (seconds since 1989-12-31 UTC)
  const start = (Date.UTC(2027, 0, 10, 7) - Date.UTC(1989, 11, 31)) / 1000;

  it("reads a FIT run: distance, timer time and the fastest stretch", () => {
    const [run] = parseFit(fitFile(start, track()));
    expect(run.distanceKm).toBe(12);
    expect(Math.abs(run.durationSec - 3870)).toBeLessThan(15); // 4×6:00 + 5×4:30 + 3×6:00
    expect(run.source).toBe(`fit:${start}`);
    expect(run.best?.distanceKm).toBe(5);
    expect(run.best!.durationSec).toBeGreaterThanOrEqual(1349);
    expect(run.best!.durationSec).toBeLessThan(1365);
  });
  it("skips sports other than running, and files that are not FIT", () => {
    expect(parseFit(fitFile(start, track(), 2))).toEqual([]);
    expect(() => parseFit(new Uint8Array(40))).toThrow();
  });
  it("finds no stretch in a run too short for one", () => {
    expect(bestStretch([{ t: 0, m: 0 }, { t: 600, m: 2500 }], 2.5)).toBeUndefined();
  });
  it("reads TCX laps and trackpoints", () => {
    const tp = track().map((p) => `<Trackpoint><Time>${new Date(Date.UTC(2027, 0, 10, 7) + p.t * 1000).toISOString()}</Time><DistanceMeters>${p.m}</DistanceMeters></Trackpoint>`).join("");
    const xml = `<TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2027-01-10T07:00:00Z</Id><Lap StartTime="x"><TotalTimeSeconds>4000</TotalTimeSeconds><DistanceMeters>12000</DistanceMeters><Track>${tp}</Track></Lap></Activity></Activities></TrainingCenterDatabase>`;
    const [run] = parseTcx(xml);
    expect(run).toMatchObject({ distanceKm: 12, durationSec: 4000, source: "tcx:2027-01-10T07:00:00Z" });
    expect(run.best?.distanceKm).toBe(5);
  });
  it("reads a GPX track", () => {
    // ~1.1 km north in 6 minutes, then ~1.1 km more
    const xml = `<gpx><trk><trkseg>
      <trkpt lat="32.0000" lon="34.8000"><time>2027-01-10T07:00:00Z</time></trkpt>
      <trkpt lat="32.0100" lon="34.8000"><time>2027-01-10T07:06:00Z</time></trkpt>
      <trkpt lat="32.0200" lon="34.8000"><time>2027-01-10T07:12:00Z</time></trkpt>
    </trkseg></trk></gpx>`;
    const [run] = parseGpx(xml);
    expect(run.distanceKm).toBeCloseTo(2.22, 1);
    expect(run.durationSec).toBe(720);
  });
  it("reads runs from intervals.icu and ignores rides", () => {
    const runs = fromIntervals([
      { id: "i1", type: "Run", start_date_local: "2027-01-10T07:00:00", distance: 10020, moving_time: 3000 },
      { id: "i2", type: "Ride", start_date_local: "2027-01-10T09:00:00", distance: 40000, moving_time: 5000 },
    ]);
    expect(runs).toEqual([{ date: "2027-01-10", distanceKm: 10.02, durationSec: 3000, source: "icu:i1" }]);
  });
});

describe("importing into the log", () => {
  const planned: PlannedRun[] = [
    { id: "p1", date: "2027-01-10", type: "recovery", distanceKm: 6 },
    { id: "p2", date: "2027-01-10", type: "long", distanceKm: 12 },
  ];
  it("links to the planned workout of the day closest in distance", () => {
    const { add } = planImport([{ date: "2027-01-10", distanceKm: 11.8, durationSec: 4000, source: "fit:1" }], [], planned);
    expect(add[0]).toMatchObject({ plannedRunId: "p2", source: "fit:1" });
  });
  it("skips runs already imported or logged by hand", () => {
    const done: CompletedRun[] = [
      { id: "c1", date: "2027-01-10", distanceKm: 6, durationSec: 2100, source: "icu:9" },
      { id: "c2", date: "2027-01-11", distanceKm: 5, durationSec: 1800 },
    ];
    const res = planImport(
      [
        { date: "2027-01-10", distanceKm: 6.1, durationSec: 2110, source: "icu:9" },
        { date: "2027-01-11", distanceKm: 5.1, durationSec: 1850, source: "fit:2" },
        { date: "2027-01-12", distanceKm: 8, durationSec: 2900, source: "fit:3" },
      ],
      done,
      planned,
    );
    expect(res.duplicates).toBe(2);
    expect(res.add.map((r) => r.source)).toEqual(["fit:3"]);
  });
});
