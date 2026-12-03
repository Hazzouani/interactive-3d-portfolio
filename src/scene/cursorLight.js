import { prefersReducedMotion } from '../animation/tween.js';

export const CURSOR_LIGHT_RANGE = Object.freeze({ x: 0.8, y: 0.5 }); // metres the key light may shift

/** How far the key light shifts for a pointer at (nx, ny), each from -1 to 1. */
export function cursorLightOffset(nx, ny, range = CURSOR_LIGHT_RANGE) {
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  return { x: clamp(nx) * range.x, y: -clamp(ny) * range.y };
}

/** Light follows the cursor (REQ-067): the key light shifts slightly with the
 *  mouse, so the facets catch the light as you move. Mouse only (not touch or
 *  pen) and off under reduced motion. The light eases toward its target so
 *  quick movements don't flicker. */
export function createCursorLight(stage, { win = window } = {}) {
  const fine = typeof win.matchMedia === 'function' && win.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!fine) return { dispose() {} };
  const light = stage.keyLight;
  const base = light.position.clone();
  const target = base.clone();

  const step = () => {
    light.position.lerp(target, 0.08);
    if (light.position.distanceToSquared(target) < 1e-6) { light.position.copy(target); return false; }
    return true;
  };
  const onMove = (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    if (prefersReducedMotion()) { target.copy(base); light.position.copy(base); return; }
    const o = cursorLightOffset((e.clientX / win.innerWidth) * 2 - 1, (e.clientY / win.innerHeight) * 2 - 1);
    target.set(base.x + o.x, base.y + o.y, base.z);
    stage.addUpdater(step);
  };
  win.addEventListener('pointermove', onMove, { passive: true });
  return { dispose() { win.removeEventListener('pointermove', onMove); stage.removeUpdater(step); light.position.copy(base); } };
}
