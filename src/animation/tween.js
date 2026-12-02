import { EASE } from './easing.js';

/** Runs onUpdate(k) with k eased from 0 to 1 over `duration` ms, driven by the
 *  stage's frame loop (so it works with render-on-demand). Returns { cancel, done }.
 *  duration 0 jumps straight to the end (used for reduced motion). */
export function tween(stage, { duration, ease = EASE.inOut, onUpdate, onDone }) {
  let elapsed = 0;
  let cancelled = false;
  let resolve;
  const done = new Promise((r) => { resolve = r; });
  const finish = () => { stage.removeUpdater(step); onDone?.(); resolve(); };
  const step = (dt) => {
    if (cancelled) { stage.removeUpdater(step); resolve(); return false; }
    elapsed += dt;
    const k = duration <= 0 ? 1 : Math.min(elapsed / duration, 1);
    onUpdate(ease(k));
    if (k >= 1) { finish(); return false; }
    return true;
  };
  stage.addUpdater(step);
  return { cancel: () => { cancelled = true; }, done };
}

export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
