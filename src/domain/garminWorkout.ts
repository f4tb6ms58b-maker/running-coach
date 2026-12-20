/**
 * A structured workout in the shape of Garmin's Training API (workouts with segments and steps).
 *
 * TO VERIFY against the Training API spec in the Garmin Developer Portal once access is granted:
 * field names, enum values and units below follow Garmin's published workout model (distances in
 * metres, pace targets as speed in m/s), but the portal's spec is the authority.
 */
export type GarminIntensity = "WARMUP" | "ACTIVE" | "INTERVAL" | "RECOVERY" | "COOLDOWN";

export interface GarminStep {
  type: "WorkoutStep";
  stepOrder: number;
  intensity: GarminIntensity;
  description?: string;
  durationType: "DISTANCE";
  /** Metres. */
  durationValue: number;
  durationValueType: "METER";
  targetType: "PACE" | "OPEN";
  /** Speed in m/s: low is the slow end of the pace range, high the fast end. */
  targetValueLow?: number;
  targetValueHigh?: number;
}

export interface GarminRepeat {
  type: "WorkoutRepeatStep";
  stepOrder: number;
  repeatType: "REPEAT_UNTIL_STEPS_CMPLT";
  repeatValue: number;
  steps: GarminStep[];
}

export interface GarminWorkout {
  workoutName: string;
  description?: string;
  sport: "RUNNING";
  /** Our planned run id, so a re-send can find and replace what was sent before. */
  workoutSourceId: string;
  estimatedDistanceInMeters: number;
  segments: { segmentOrder: 1; sport: "RUNNING"; steps: (GarminStep | GarminRepeat)[] }[];
}
