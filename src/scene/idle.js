import { prefersReducedMotion } from '../animation/tween.js';

export const IDLE_AMPLITUDE = 0.004; // metres: the figure rises and settles 4 mm
export const IDLE_PERIOD_MS = 4800; // one slow breath
export const IDLE_TIMEOUT_MS = 60000; // stop after a minute without input, to save battery

/** The breathing offset at time t (ms): a slow sine, never more than the amplitude. */
export const idleOffset = (t, amplitude = IDLE_AMPLITUDE, period = IDLE_PERIOD_MS) => amplitude * Math.sin((2 * Math.PI * t) / period);

/** Idle motion (REQ-034, DEC-009): in the overview the whole figure rises and
 *  settles like a slow breath. It moves the model as a whole, never single
 *  parts, so it can't fight the pose system, and picking keeps working because
 *  raycasts use the current position. Off under reduced motion, while a part
 *  is hovered or open, when the tab is hidden, and after a minute without input. */
export function createIdleMotion(stage, model, store, { doc = document } = {}) {
  const base = model.position.y;
  let t = 0;
  let running = false;
  let lastInput = performance.now();

  const wanted = () => {
    const s = store.get();
    return s.mode === 'overview' && !s.hovered && !doc.hidden && !prefersReducedMotion() && performance.now() - lastInput < IDLE_TIMEOUT_MS;
  };

  const step = (dt) => {
    if (wanted()) {
      t += dt;
      model.position.y = base + idleOffset(t);
      return true;
    }
    // Settle back to rest smoothly, then stop drawing frames.
    const gap = base - model.position.y;
    if (Math.abs(gap) > 1e-5) { model.position.y += gap * 0.15; return true; }
    model.position.y = base;
    running = false;
    stage.removeUpdater(step);
    return false;
  };

  const wake = () => {
    lastInput = performance.now();
    if (!running && wanted()) { running = true; stage.addUpdater(step); }
  };

  const unsubscribe = store.subscribe(wake);
  for (const type of ['pointermove', 'keydown', 'wheel', 'touchstart']) doc.addEventListener(type, wake, { passive: true });
  doc.addEventListener('visibilitychange', wake);
  wake();

  return {
    dispose() {
      unsubscribe?.();
      for (const type of ['pointermove', 'keydown', 'wheel', 'touchstart']) doc.removeEventListener(type, wake);
      doc.removeEventListener('visibilitychange', wake);
      stage.removeUpdater(step);
      model.position.y = base;
    },
  };
}
