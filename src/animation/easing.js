/** CSS-style cubic-bezier easing (x1, y1, x2, y2), solved with Newton's method
 *  and a bisection fallback. Same curves as the Design System motion tokens. */
export function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  const solveT = (x) => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-6) return t;
      const d = slopeX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    let lo = 0, hi = 1; t = x;
    while (hi - lo > 1e-6) { if (sampleX(t) < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    return t;
  };
  return (x) => (x <= 0 ? 0 : x >= 1 ? 1 : sampleY(solveT(x)));
}

/** "Lock": eases in, overshoots by ~1.5% and settles, like a part clicking into its socket. */
export function backOut(s = 0.6) {
  return (t) => { const u = t - 1; return 1 + (s + 1) * u * u * u + s * u * u; };
}

export const EASE = Object.freeze({
  out: cubicBezier(0.16, 1, 0.3, 1),
  inOut: cubicBezier(0.65, 0, 0.35, 1),
  lock: backOut(0.6),
  linear: (t) => t,
});
