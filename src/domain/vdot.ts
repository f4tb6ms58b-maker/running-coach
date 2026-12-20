/**
 * Running fitness math from Daniels & Gilbert ("Oxygen Power").
 * Velocity is in metres per minute, time in minutes.
 */

/** Oxygen cost (ml/kg/min) of running at velocity v. */
export function vo2AtVelocity(v: number): number {
  return -4.6 + 0.182258 * v + 0.000104 * v * v;
}

/** Fraction of VO2max that can be sustained for a race lasting tMin minutes. */
export function fractionSustainable(tMin: number): number {
  return 0.8 + 0.1894393 * Math.exp(-0.012778 * tMin) + 0.2989558 * Math.exp(-0.1932605 * tMin);
}

/** VDOT (effective VO2max) from a race result. */
export function vdotFromRace(distanceKm: number, timeSec: number): number {
  const tMin = timeSec / 60;
  const v = (distanceKm * 1000) / tMin;
  return vo2AtVelocity(v) / fractionSustainable(tMin);
}

/** Velocity (m/min) whose oxygen cost equals vo2: inverse of vo2AtVelocity. */
export function velocityAtVo2(vo2: number): number {
  const a = 0.000104;
  const b = 0.182258;
  const c = -(4.6 + vo2);
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
}

/** Pace (sec/km) when running at `fraction` of VDOT. */
export function paceAtIntensity(vdot: number, fraction: number): number {
  return 60_000 / velocityAtVo2(vdot * fraction);
}
