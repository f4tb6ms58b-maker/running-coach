/** Small mesh builders for the watch: interleaved position (3), normal (3), uv (2). */
export type Mesh = number[];

interface Pt { a: number; b: number; na: number; nb: number }

/** A rounded rectangle's outline, with its normals. */
function outline(a0: number, a1: number, b0: number, b1: number, r: number, steps = 5): Pt[] {
  const pts: Pt[] = [];
  const corner = (ca: number, cb: number, from: number) => {
    for (let i = 0; i <= steps; i++) {
      const t = from + (i / steps) * (Math.PI / 2);
      pts.push({ a: ca + Math.cos(t) * r, b: cb + Math.sin(t) * r, na: Math.cos(t), nb: Math.sin(t) });
    }
  };
  corner(a1 - r, b1 - r, 0);
  corner(a0 + r, b1 - r, Math.PI / 2);
  corner(a0 + r, b0 + r, Math.PI);
  corner(a1 - r, b0 + r, Math.PI * 1.5);
  return [...pts, pts[0]];
}

function quad(m: Mesh, p: number[][]) {
  for (const i of [0, 1, 2, 0, 2, 3]) m.push(...p[i]);
}

/** A ring (or a disc, when `inner` is 0) around the z axis, with rounded edges. */
export function ring(inner: number, outer: number, z0: number, z1: number, bevel: number, sides = 96): Mesh {
  const m: Mesh = [];
  const line = outline(inner === 0 ? -bevel : inner, outer, z0, z1, bevel);
  const at = (p: Pt, k: number) => {
    const t = (k / sides) * Math.PI * 2;
    const r = Math.max(0, p.a);
    return [Math.cos(t) * r, Math.sin(t) * r, p.b, Math.cos(t) * p.na, Math.sin(t) * p.na, p.nb, (Math.cos(t) * r) / outer, (Math.sin(t) * r) / outer];
  };
  for (let i = 0; i + 1 < line.length; i++) {
    if (line[i].a <= 0 && line[i + 1].a <= 0) continue;
    for (let k = 0; k < sides; k++) quad(m, [at(line[i], k), at(line[i + 1], k), at(line[i + 1], k + 1), at(line[i], k + 1)]);
  }
  return m;
}

/** A box standing on the ring at `angle`, `height` tall. */
export function bar(angle: number, radius: number, width: number, depth: number, z: number, height: number): Mesh {
  const m: Mesh = [];
  const c = Math.cos(angle), s = Math.sin(angle);
  const put = (x: number, y: number, w: number, nx: number, ny: number, nz: number) => {
    const rx = radius + x;
    return [c * rx - s * y, s * rx + c * y, w, c * nx - s * ny, s * nx + c * ny, nz, 0, 0];
  };
  const X = depth / 2, Y = width / 2, t = z + height;
  quad(m, [put(-X, -Y, t, 0, 0, 1), put(X, -Y, t, 0, 0, 1), put(X, Y, t, 0, 0, 1), put(-X, Y, t, 0, 0, 1)]);
  quad(m, [put(X, -Y, z, 1, 0, 0), put(X, Y, z, 1, 0, 0), put(X, Y, t, 1, 0, 0), put(X, -Y, t, 1, 0, 0)]);
  quad(m, [put(-X, -Y, z, -1, 0, 0), put(-X, Y, z, -1, 0, 0), put(-X, Y, t, -1, 0, 0), put(-X, -Y, t, -1, 0, 0)]);
  quad(m, [put(-X, Y, z, 0, 1, 0), put(X, Y, z, 0, 1, 0), put(X, Y, t, 0, 1, 0), put(-X, Y, t, 0, 1, 0)]);
  quad(m, [put(-X, -Y, z, 0, -1, 0), put(X, -Y, z, 0, -1, 0), put(X, -Y, t, 0, -1, 0), put(-X, -Y, t, 0, -1, 0)]);
  return m;
}

/** Half of the strap, curving away behind the watch. `side` is 1 (top) or -1 (bottom). */
export function strap(side: 1 | -1): Mesh {
  const m: Mesh = [];
  const n = 40;
  const line = outline(-1, 1, -0.055, 0.055, 0.05, 4);
  const at = (i: number, p: Pt) => {
    const t = i / n;
    const turn = 0.25 + t * 1.75; // radians: leaves the case almost flat, then curls back
    // The curve is an arc of radius 1.15, starting at the case's edge.
    const y = 0.9 + 1.15 * (Math.sin(turn) - Math.sin(0.25));
    const z = -0.12 - 1.15 * (Math.cos(0.25) - Math.cos(turn));
    const half = 0.56 - 0.12 * t;
    const [ny, nz] = [Math.sin(turn), Math.cos(turn)];
    return [p.a * half, side * (y + p.b * ny), z + p.b * nz, p.na, side * p.nb * ny, p.nb * nz, p.a, t];
  };
  for (let i = 0; i < n; i++) for (let k = 0; k + 1 < line.length; k++) quad(m, [at(i, line[k]), at(i, line[k + 1]), at(i + 1, line[k + 1]), at(i + 1, line[k])]);
  return m;
}

/** A button on the side of the case, pointing out at `angle`. */
export function button(angle: number): Mesh {
  const c = Math.cos(angle), s = Math.sin(angle);
  const src = ring(0, 0.075, 0, 0.14, 0.025, 28);
  const m: Mesh = [];
  for (let i = 0; i < src.length; i += 8) {
    const turn = (x: number, y: number, z: number, d: number) => [c * (z + d) - s * x, s * (z + d) + c * x, y];
    m.push(...turn(src[i], src[i + 1], src[i + 2], 1.0).map((v, k) => (k === 2 ? v - 0.12 : v)), ...turn(src[i + 3], src[i + 4], src[i + 5], 0), 0, 0);
  }
  return m;
}
