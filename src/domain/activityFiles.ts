import type { RunMetrics } from "./types";
import { vdotFromRace } from "./vdot";

/** One run read from a watch file or from intervals.icu, before it is logged. */
export interface ImportedRun {
  /** Local date, YYYY-MM-DD. */
  date: string;
  distanceKm: number;
  /** Moving (timer) time when the file has it. */
  durationSec: number;
  /** Stable id of the activity, to skip it when imported again. */
  source: string;
  /** Fastest continuous stretch of 3/5/10 km inside the run, when the file has a track. */
  best?: { distanceKm: number; durationSec: number };
  metrics?: RunMetrics;
}

/** A point on the track: seconds since the start and metres covered. */
export interface TrackPoint {
  t: number;
  m: number;
}

const BEST_DISTANCES_KM = [3, 5, 10];

/**
 * The fastest continuous stretch of 3, 5 or 10 km (whichever says most about fitness),
 * only when it is clearly shorter than the whole run. Two pointers per distance: O(n).
 */
export function bestStretch(points: TrackPoint[], totalKm: number): ImportedRun["best"] {
  let best: { distanceKm: number; durationSec: number; vdot: number } | undefined;
  for (const km of BEST_DISTANCES_KM) {
    if (km > totalKm - 0.5) break;
    const target = km * 1000;
    let i = 0;
    let fastest = Infinity;
    for (let j = 0; j < points.length; j++) {
      while (i + 1 < j && points[j].m - points[i + 1].m >= target) i++;
      const covered = points[j].m - points[i].m;
      if (covered >= target) fastest = Math.min(fastest, ((points[j].t - points[i].t) * target) / covered);
    }
    if (!Number.isFinite(fastest) || fastest <= 0) continue;
    const vdot = vdotFromRace(km, fastest);
    if (!best || vdot > best.vdot) best = { distanceKm: km, durationSec: Math.round(fastest), vdot };
  }
  return best && { distanceKm: best.distanceKm, durationSec: best.durationSec };
}

/** YYYY-MM-DD of a moment in the device's local time. */
export function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

// ---------- FIT (Garmin's binary format) ----------

const FIT_EPOCH_MS = Date.UTC(1989, 11, 31);
const MSG_SESSION = 18;
const MSG_RECORD = 20;
const RUNNING = 1;

interface FieldDef {
  num: number;
  size: number;
  base: number;
}
interface MsgDef {
  global: number;
  little: boolean;
  fields: FieldDef[];
  devSize: number;
}

/**
 * Reads the run sessions of a FIT activity file: sport, start, timer time, distance, and the
 * distance/time track for the fastest stretch. Throws on a file that is not FIT.
 */
export function parseFit(bytes: Uint8Array): ImportedRun[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerSize = bytes[0];
  if (bytes.length < 14 || String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) !== ".FIT") throw new Error("זה לא קובץ FIT");
  const dataEnd = Math.min(bytes.length, headerSize + view.getUint32(4, true));
  const defs = new Map<number, MsgDef>();
  const sessions: { start: number; timer: number; distance: number; sport: number }[] = [];
  const track: { ts: number; m: number }[] = [];
  let lastTs = 0;
  let p = headerSize;

  const read = (off: number, size: number, base: number, little: boolean): number | undefined => {
    const t = base & 0x1f;
    if (size === 1) {
      const v = view.getUint8(off);
      return v === 0xff ? undefined : v;
    }
    if (size === 2 && (t === 3 || t === 4)) {
      const v = t === 3 ? view.getInt16(off, little) : view.getUint16(off, little);
      return v === 0xffff || v === 0x7fff ? undefined : v;
    }
    if (size === 4 && (t === 5 || t === 6)) {
      const v = t === 5 ? view.getInt32(off, little) : view.getUint32(off, little);
      return v === 0xffffffff || v === 0x7fffffff ? undefined : v;
    }
    return undefined;
  };

  while (p < dataEnd) {
    const h = bytes[p++];
    if (h & 0x80) {
      // Compressed timestamp header: a data message with a 5-bit time offset.
      const local = (h >> 5) & 0x3;
      const offset = h & 0x1f;
      const def = defs.get(local);
      if (!def) throw new Error("קובץ FIT פגום");
      lastTs = (lastTs & ~0x1f) + offset + (offset < (lastTs & 0x1f) ? 0x20 : 0);
      p = readData(def, p, lastTs);
      continue;
    }
    const local = h & 0x0f;
    if (h & 0x40) {
      const little = bytes[p + 1] === 0;
      const global = little ? view.getUint16(p + 2, true) : view.getUint16(p + 2, false);
      const n = bytes[p + 4];
      const fields: FieldDef[] = [];
      for (let i = 0; i < n; i++) fields.push({ num: bytes[p + 5 + i * 3], size: bytes[p + 6 + i * 3], base: bytes[p + 7 + i * 3] });
      p += 5 + n * 3;
      let devSize = 0;
      if (h & 0x20) {
        const dn = bytes[p++];
        for (let i = 0; i < dn; i++) devSize += bytes[p + 1 + i * 3];
        p += dn * 3;
      }
      defs.set(local, { global, little, fields, devSize });
    } else {
      const def = defs.get(local);
      if (!def) throw new Error("קובץ FIT פגום");
      p = readData(def, p);
    }
  }

  function readData(def: MsgDef, at: number, compressedTs?: number): number {
    let off = at;
    const v: Record<number, number | undefined> = {};
    for (const f of def.fields) {
      if (off + f.size > bytes.length) throw new Error("קובץ FIT קטוע");
      v[f.num] = read(off, f.size, f.base, def.little);
      off += f.size;
    }
    off += def.devSize;
    const ts = v[253] ?? compressedTs;
    if (v[253] !== undefined) lastTs = v[253];
    if (def.global === MSG_RECORD && ts !== undefined && v[5] !== undefined) track.push({ ts, m: v[5] / 100 });
    if (def.global === MSG_SESSION && v[2] !== undefined && v[7] !== undefined && v[9] !== undefined) {
      sessions.push({ start: v[2], timer: v[7] / 1000, distance: v[9] / 100, sport: v[5] ?? 0 });
    }
    return off;
  }

  return sessions
    .filter((s) => s.sport === RUNNING && s.distance >= 500 && s.timer >= 120)
    .map((s) => {
      const distanceKm = round2(s.distance / 1000);
      const points = track.filter((r) => r.ts >= s.start && r.ts <= s.start + s.timer * 3).map((r) => ({ t: r.ts - s.start, m: r.m }));
      const best = points.length > 10 ? bestStretch(points, distanceKm) : undefined;
      return {
        date: localDate(new Date(FIT_EPOCH_MS + s.start * 1000)),
        distanceKm,
        durationSec: Math.round(s.timer),
        source: `fit:${s.start}`,
        ...(best ? { best } : {}),
      };
    });
}

// ---------- TCX and GPX (XML) ----------

const tag = (xml: string, name: string) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${name}[^>]*>([^<]*)</(?:\\w+:)?${name}>`, "g"))].map((m) => m[1].trim());

/** A Garmin TCX file: laps add up to the run; trackpoints give the fastest stretch. */
export function parseTcx(xml: string): ImportedRun[] {
  const activities = xml.split(/<(?:\w+:)?Activity\b/).slice(1);
  return activities.flatMap((a): ImportedRun[] => {
    const sport = /Sport="(\w+)"/.exec(a)?.[1] ?? "Running";
    if (sport !== "Running") return [];
    const laps = a.split(/<(?:\w+:)?Lap\b/).slice(1);
    let sec = 0;
    let m = 0;
    for (const lap of laps) {
      const head = lap.split(/<(?:\w+:)?Track\b/)[0];
      sec += Number(tag(head, "TotalTimeSeconds")[0] ?? 0);
      m += Number(tag(head, "DistanceMeters")[0] ?? 0);
    }
    const id = tag(a, "Id")[0];
    if (!id || m < 500 || sec < 120) return [];
    const start = Date.parse(id);
    const points = [...a.matchAll(/<(?:\w+:)?Trackpoint>([\s\S]*?)<\/(?:\w+:)?Trackpoint>/g)].flatMap((tp) => {
      const t = Date.parse(tag(tp[1], "Time")[0] ?? "");
      const d = Number(tag(tp[1], "DistanceMeters")[0]);
      return Number.isFinite(t) && Number.isFinite(d) ? [{ t: (t - start) / 1000, m: d }] : [];
    });
    const distanceKm = round2(m / 1000);
    const best = points.length > 10 ? bestStretch(points, distanceKm) : undefined;
    return [{ date: localDate(new Date(start)), distanceKm, durationSec: Math.round(sec), source: `tcx:${id}`, ...(best ? { best } : {}) }];
  });
}

/** Metres between two points on Earth. */
export function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = (x: number) => (x * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

/** A GPX track: distance from the points, time from the first to the last (stops included). */
export function parseGpx(xml: string): ImportedRun[] {
  const pts = [...xml.matchAll(/<trkpt\b[^>]*?lat="([-\d.]+)"[^>]*?lon="([-\d.]+)"[^>]*>([\s\S]*?)<\/trkpt>/g)].flatMap((m) => {
    const t = Date.parse(tag(m[3], "time")[0] ?? "");
    return Number.isFinite(t) ? [{ lat: Number(m[1]), lon: Number(m[2]), t }] : [];
  });
  if (pts.length < 2) return [];
  const points: TrackPoint[] = [{ t: 0, m: 0 }];
  for (let i = 1; i < pts.length; i++) {
    points.push({ t: (pts[i].t - pts[0].t) / 1000, m: points[i - 1].m + haversineM(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon) });
  }
  const last = points[points.length - 1];
  if (last.m < 500 || last.t < 120) return [];
  const distanceKm = round2(last.m / 1000);
  const best = bestStretch(points, distanceKm);
  return [{ date: localDate(new Date(pts[0].t)), distanceKm, durationSec: Math.round(last.t), source: `gpx:${pts[0].t}`, ...(best ? { best } : {}) }];
}

// ---------- intervals.icu ----------

export interface IcuActivity {
  id: string | number;
  type?: string;
  start_date_local?: string;
  distance?: number | null;
  moving_time?: number | null;
  elapsed_time?: number | null;
}

const ICU_RUN_TYPES = new Set(["Run", "TrailRun", "VirtualRun"]);

/** Runs from intervals.icu's activity list (synced there from Garmin Connect). */
export function fromIntervals(list: IcuActivity[]): ImportedRun[] {
  return list.flatMap((a): ImportedRun[] => {
    const sec = a.moving_time || a.elapsed_time || 0;
    const m = a.distance ?? 0;
    if (!ICU_RUN_TYPES.has(a.type ?? "") || !a.start_date_local || m < 500 || sec < 120) return [];
    return [{ date: a.start_date_local.slice(0, 10), distanceKm: round2(m / 1000), durationSec: Math.round(sec), source: `icu:${a.id}` }];
  });
}
