/**
 * Encodes a structured running workout as a Garmin FIT "workout" file.
 * Pure bytes, no browser APIs. Spec: FIT protocol (header, definition/data records, CRC-16),
 * messages file_id (0), workout (26) and workout_step (27).
 */
import type { Workout, WorkoutStep, StepKind } from "./workouts";

const FIT_EPOCH_SEC = 631065600; // 1989-12-31T00:00:00Z

// FIT base types
const ENUM = 0x00;
const UINT16 = 0x84;
const UINT32 = 0x86;
const UINT32Z = 0x8c;
const STRING = 0x07;

const MESG_FILE_ID = 0;
const MESG_WORKOUT = 26;
const MESG_WORKOUT_STEP = 27;

const DURATION_DISTANCE = 1;
const DURATION_REPEAT_UNTIL_STEPS_COMPLETE = 6;
const TARGET_SPEED = 0;
const TARGET_OPEN = 2;

const INTENSITY: Record<StepKind, number> = { steady: 0, work: 0, warmup: 2, cooldown: 3, recover: 4 };
/** English step names: many watches cannot draw Hebrew. */
const STEP_NAME: Record<StepKind, string> = {
  warmup: "Warm up",
  steady: "Run",
  work: "Fast",
  recover: "Recover",
  cooldown: "Cool down",
};

const CRC_TABLE = [
  0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401,
  0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400,
];

export function fitCrc(bytes: Uint8Array, start = 0, end = bytes.length): number {
  let crc = 0;
  for (let i = start; i < end; i++) {
    const byte = bytes[i];
    let tmp = CRC_TABLE[crc & 0xf];
    crc = (crc >> 4) & 0x0fff;
    crc = crc ^ tmp ^ CRC_TABLE[byte & 0xf];
    tmp = CRC_TABLE[crc & 0xf];
    crc = (crc >> 4) & 0x0fff;
    crc = crc ^ tmp ^ CRC_TABLE[(byte >> 4) & 0xf];
  }
  return crc;
}

interface Field {
  num: number;
  type: number;
  size: number;
  value: number | string;
}

const num = (n: number, type: number, value: number): Field => ({
  num: n,
  type,
  size: type === ENUM ? 1 : type === UINT16 ? 2 : 4,
  value,
});
const str = (n: number, value: string, size: number): Field => ({ num: n, type: STRING, size, value });

class Writer {
  private bytes: number[] = [];

  /** A definition record followed by its data record, both on local message type 0. */
  message(global: number, fields: Field[]) {
    this.bytes.push(0x40, 0, 0, global & 0xff, global >> 8, fields.length);
    for (const f of fields) this.bytes.push(f.num, f.size, f.type);
    this.bytes.push(0x00);
    for (const f of fields) {
      if (typeof f.value === "string") {
        const encoded = new TextEncoder().encode(f.value).slice(0, f.size - 1);
        for (let i = 0; i < f.size; i++) this.bytes.push(encoded[i] ?? 0);
      } else {
        let v = Math.max(0, Math.round(f.value));
        for (let i = 0; i < f.size; i++) {
          this.bytes.push(v & 0xff);
          v = Math.floor(v / 256);
        }
      }
    }
  }

  finish(): Uint8Array {
    const dataSize = this.bytes.length;
    const out = new Uint8Array(14 + dataSize + 2);
    out.set([14, 0x20, 0x54, 0x08, dataSize & 0xff, (dataSize >> 8) & 0xff, (dataSize >> 16) & 0xff, dataSize >>> 24, 0x2e, 0x46, 0x49, 0x54]);
    const headerCrc = fitCrc(out, 0, 12);
    out[12] = headerCrc & 0xff;
    out[13] = headerCrc >> 8;
    out.set(this.bytes, 14);
    const crc = fitCrc(out, 0, 14 + dataSize);
    out[14 + dataSize] = crc & 0xff;
    out[15 + dataSize] = crc >> 8;
    return out;
  }
}

/** Pace (sec/km) to speed in mm/s, the unit of custom_target_speed (m/s, scale 1000). */
const mmPerSec = (secPerKm: number) => (1000 / secPerKm) * 1000;

function stepFields(index: number, step: WorkoutStep): Field[] {
  return [
    num(254, UINT16, index),
    str(0, STEP_NAME[step.kind], 16),
    num(1, ENUM, DURATION_DISTANCE),
    num(2, UINT32, step.distanceKm * 1000 * 100), // centimetres
    num(3, ENUM, TARGET_SPEED),
    num(4, UINT32, 0), // 0 = custom range
    num(5, UINT32, mmPerSec(step.pace.slowSecPerKm)),
    num(6, UINT32, mmPerSec(step.pace.fastSecPerKm)),
    num(7, ENUM, INTENSITY[step.kind]),
  ];
}

function repeatFields(index: number, fromIndex: number, times: number): Field[] {
  return [
    num(254, UINT16, index),
    str(0, "Repeat", 16),
    num(1, ENUM, DURATION_REPEAT_UNTIL_STEPS_COMPLETE),
    num(2, UINT32, fromIndex),
    num(3, ENUM, TARGET_OPEN),
    num(4, UINT32, times),
    num(5, UINT32, 0),
    num(6, UINT32, 0),
    num(7, ENUM, 0),
  ];
}

/**
 * The FIT file for a workout. Consecutive steps with the same `repeat` become one block
 * followed by a repeat step, which is how watches loop intervals.
 */
export function encodeWorkoutFit(workout: Workout, name: string, createdAtMs: number): Uint8Array {
  const records: Field[][] = [];
  const steps = workout.steps;
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (!step.repeat) {
      records.push(stepFields(records.length, step));
      continue;
    }
    const first = records.length;
    let j = i;
    while (j < steps.length && steps[j].repeat === step.repeat) {
      records.push(stepFields(records.length, steps[j]));
      j++;
    }
    records.push(repeatFields(records.length, first, step.repeat));
    i = j - 1;
  }

  const w = new Writer();
  const created = Math.floor(createdAtMs / 1000) - FIT_EPOCH_SEC;
  w.message(MESG_FILE_ID, [
    num(0, ENUM, 5), // type: workout
    num(1, UINT16, 255), // manufacturer: development
    num(2, UINT16, 0),
    num(3, UINT32Z, (created % 0xfffffffe) + 1),
    num(4, UINT32, created),
  ]);
  w.message(MESG_WORKOUT, [
    num(4, ENUM, 1), // sport: running
    num(6, UINT16, records.length),
    str(8, name, 32),
  ]);
  for (const r of records) w.message(MESG_WORKOUT_STEP, r);
  return w.finish();
}
