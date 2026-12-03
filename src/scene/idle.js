import { prefersReducedMotion } from '../animation/tween.js';

export const IDLE_AMPLITUDE = 0.004; // metres: the figure rises and settles 4 mm
export const IDLE_PERIOD_MS = 4800; // one slow breath
export const IDLE_TIMEOUT_MS = 300000; // stop after five minutes without input, to save battery
export const SPIN_PERIOD_MS = 40000; // one slow turn (DEC-053)
export const SPIN_DELAY_MS = 2500; // the turn starts after this long without input
export const DRAG_SPEED = 0.008; // radians per pixel dragged (DEC-057): a 400 px drag is about half a turn
const COAST_MS = 380; // how quickly a flicked turn slows down
const SPIN_SPEED = (2 * Math.PI) / SPIN_PERIOD_MS; // radians per ms
const TWO_PI = 2 * Math.PI;

/** After a drag is released, the figure keeps turning for a moment and slows
 *  down (pure, unit-tested). velocity in radians per ms; returns the new state. */
export function coast({ angle, velocity }, dt) {
  const v = velocity * Math.exp(-dt / COAST_MS);
  let a = angle + ((velocity + v) / 2) * dt;
  if (a > Math.PI) a -= 2 * Math.PI;
  if (a <= -Math.PI) a += 2 * Math.PI;
  return { angle: a, velocity: Math.abs(v) < 2e-6 ? 0 : v };
}

/** One step of the turntable (pure, unit-tested). mode: 'spin' turns at the slow
 *  speed (easing in), 'hold' stops where it is, 'front' turns back the short way
 *  to face the viewer. Returns the new { angle, velocity }, angle kept in (-π, π]. */
export function spinStep({ angle, velocity }, dt, mode) {
  if (mode === 'spin') {
    const v = velocity + (SPIN_SPEED - velocity) * (1 - Math.exp(-dt / 600));
    let a = angle + v * dt;
    if (a > Math.PI) a -= TWO_PI;
    return { angle: a, velocity: v };
  }
  if (mode === 'hold') return { angle, velocity: 0 };
  const a = angle - TWO_PI * Math.round(angle / TWO_PI); // nearest front, the short way
  const next = a * Math.exp(-dt / 90);
  return { angle: Math.abs(next) < 0.01 ? 0 : next, velocity: 0 }; // the last half degree snaps
}

/** The breathing offset at time t (ms): a slow sine, never more than the amplitude. */
export const idleOffset = (t, amplitude = IDLE_AMPLITUDE, period = IDLE_PERIOD_MS) => amplitude * Math.sin((2 * Math.PI * t) / period);

/** Idle motion (REQ-034, DEC-009, DEC-053): in the overview the whole figure
 *  rises and settles like a slow breath, and after a few seconds without input
 *  it turns slowly like a turntable. It moves the model as a whole, never single
 *  parts, so it can't fight the pose system, and picking keeps working because
 *  raycasts use the current position. Input or a hover holds the turn where it
 *  is, and so does zooming in close (reading the serial plate stays still);
 *  opening a part and five minutes without input turn the figure back to
 *  the front. Nothing moves while the tab is hidden. Dragging left or right in
 *  the overview turns the figure all the way round, with a little momentum
 *  (DEC-057); under reduced motion it never turns by itself and doesn't coast. */
export function createIdleMotion(stage, model, store, { doc = document, dom = stage.renderer?.domElement, zoomedIn = () => false } = {}) {
  const base = model.position.y;
  let t = 0;
  let turn = { angle: 0, velocity: 0 };
  let running = false;
  let lastInput = performance.now();
  let drag = null; // { x, at, velocity } while a finger or the mouse turns the figure
  let flick = 0; // radians per ms left over after a drag

  const wanted = () => {
    const s = store.get();
    return s.mode === 'overview' && !s.hovered && !zoomedIn() && !doc.hidden && !prefersReducedMotion() && performance.now() - lastInput < IDLE_TIMEOUT_MS;
  };

  const spinMode = () => {
    const s = store.get();
    if (s.mode !== 'overview') return 'front';
    const quiet = performance.now() - lastInput;
    if (quiet >= IDLE_TIMEOUT_MS) return 'front';
    if (drag || doc.hidden || s.hovered || zoomedIn() || prefersReducedMotion() || quiet < SPIN_DELAY_MS) return 'hold';
    return 'spin';
  };

  const step = (dt) => {
    const mode = spinMode();
    if (flick && mode === 'hold' && !drag) {
      ({ angle: turn.angle, velocity: flick } = coast({ angle: turn.angle, velocity: flick }, dt));
    } else {
      if (mode !== 'hold') flick = 0;
      turn = spinStep(turn, dt, mode);
    }
    model.rotation.y = turn.angle;
    const turning = mode === 'spin' || flick !== 0 || (mode !== 'hold' && turn.angle !== 0);
    if (wanted()) {
      t += dt;
      model.position.y = base + idleOffset(t);
      return true;
    }
    // Settle back to rest smoothly, then stop drawing frames (a held turn stays as it is).
    const gap = base - model.position.y;
    if (Math.abs(gap) > 1e-5) { model.position.y += gap * 0.15; return true; }
    model.position.y = base;
    if (turning && mode !== 'hold') return true;
    running = false;
    stage.removeUpdater(step);
    return false;
  };

  const wake = () => {
    lastInput = performance.now();
    if (!running && (wanted() || turn.angle !== 0 || flick)) { running = true; stage.addUpdater(step); }
  };

  // Drag to turn (DEC-057): left and right turn the figure itself, so the camera
  // never has to fly around it (the camera keeps up/down and zoom).
  const onDown = (e) => {
    if (store.get().mode !== 'overview' || (e.pointerType === 'mouse' && e.button !== 0) || !e.isPrimary) return;
    drag = { x: e.clientX, at: performance.now(), velocity: 0 };
    flick = 0;
  };
  const onMove = (e) => {
    if (!drag || !e.isPrimary) return;
    const now = performance.now();
    const da = (e.clientX - drag.x) * DRAG_SPEED;
    drag.velocity = da / Math.max(8, now - drag.at);
    drag.x = e.clientX; drag.at = now;
    turn = { angle: coast({ angle: turn.angle + da, velocity: 0 }, 0).angle, velocity: 0 };
    model.rotation.y = turn.angle;
    stage.invalidate();
  };
  const onUp = () => {
    if (!drag) return;
    flick = prefersReducedMotion() || performance.now() - drag.at > 80 ? 0 : drag.velocity;
    drag = null;
    wake();
  };
  dom?.addEventListener('pointerdown', onDown);
  doc.addEventListener('pointermove', onMove);
  doc.addEventListener('pointerup', onUp);
  doc.addEventListener('pointercancel', onUp);
  // The turn starts after a quiet moment, without any event to wake the loop.
  const timer = setInterval(() => { if (!running && wanted() && spinMode() === 'spin') { running = true; stage.addUpdater(step); } }, 500);

  const unsubscribe = store.subscribe(wake);
  for (const type of ['pointermove', 'keydown', 'wheel', 'touchstart']) doc.addEventListener(type, wake, { passive: true });
  doc.addEventListener('visibilitychange', wake);
  wake();

  return {
    dispose() {
      unsubscribe?.();
      for (const type of ['pointermove', 'keydown', 'wheel', 'touchstart']) doc.removeEventListener(type, wake);
      doc.removeEventListener('visibilitychange', wake);
      clearInterval(timer);
      dom?.removeEventListener('pointerdown', onDown);
      doc.removeEventListener('pointermove', onMove);
      doc.removeEventListener('pointerup', onUp);
      doc.removeEventListener('pointercancel', onUp);
      stage.removeUpdater(step);
      model.position.y = base;
      model.rotation.y = 0;
    },
  };
}
