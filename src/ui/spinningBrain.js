import { BRAIN_MESH } from './brainMesh.js';

/** One turn every TURN_MS on the loading screen (DEC-052). */
export const TURN_MS = 9000;
/** The angle shown when the visitor asked for reduced motion: three-quarter view. */
export const STILL_ANGLE = Math.PI / 5;
const TILT = -0.22; // look slightly down on the brain
const LIGHT = normalize([-0.45, -0.7, 0.55]); // from the top left, toward the viewer

function normalize([x, y, z]) { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }

/** The brain turned by `angle` (radians, around the vertical axis): the faces
 *  that point toward the viewer, back to front, each with its 2D points and a
 *  shade from 0 (dark) to 1 (light). Pure, so it's unit-tested. */
export function projectBrain(angle, mesh = BRAIN_MESH) {
  const { vertices: v, faces: f } = mesh;
  const ca = Math.cos(angle), sa = Math.sin(angle), ct = Math.cos(TILT), st = Math.sin(TILT);
  const p = new Float32Array(v.length);
  for (let i = 0; i < v.length; i += 3) {
    const x = v[i] * ca + v[i + 2] * sa;
    const z0 = -v[i] * sa + v[i + 2] * ca;
    const y = v[i + 1] * ct - z0 * st;
    p[i] = x; p[i + 1] = y; p[i + 2] = v[i + 1] * st + z0 * ct;
  }
  const out = [];
  for (let k = 0; k < f.length; k += 3) {
    const a = f[k] * 3, b = f[k + 1] * 3, c = f[k + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    // y points down, so a face toward the viewer has a negative z in this cross product
    const n = normalize([uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]);
    if (n[2] >= 0) continue;
    const shade = Math.max(0, Math.min(1, 0.5 + 0.5 * -(n[0] * LIGHT[0] + n[1] * LIGHT[1] - n[2] * LIGHT[2])));
    out.push({ depth: p[a + 2] + p[b + 2] + p[c + 2], points: [p[a], p[a + 1], p[b], p[b + 1], p[c], p[c + 1]], shade });
  }
  return out.sort((m, n) => m.depth - n.depth); // far first, so nearer faces paint over them
}

/** Width of the brain on screen at `angle`, for tests and layout. */
export const projectedWidth = (angle) => {
  const xs = projectBrain(angle).flatMap((f) => [f.points[0], f.points[2], f.points[4]]);
  return Math.max(...xs) - Math.min(...xs);
};
