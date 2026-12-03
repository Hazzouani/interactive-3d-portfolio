import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DEFAULT_VIEW, setViewOffset } from './camera.js';
import { tween, prefersReducedMotion } from '../animation/tween.js';
import { EASE } from '../animation/easing.js';

const deg = THREE.MathUtils.degToRad;

/** Orbit within limits around the current "home" view: ±35° around, ±10° up
 *  and down, zoom 0.85×–1.3×, no panning. After 6 s without input the camera
 *  eases back to home. setView() moves home (overview, a focused part, …). */
export function createControls(stage, { idleReturnMs = 6000 } = {}) {
  const { camera, renderer } = stage;
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.rotateSpeed = 0.6;
  controls.addEventListener('change', stage.invalidate);
  stage.addUpdater(() => controls.enabled && controls.update());

  let home = { position: DEFAULT_VIEW.position.clone(), target: DEFAULT_VIEW.target.clone(), offsetPx: 0, offsetPy: 0 };
  // In the overview a sideways drag turns the figure itself (DEC-057), so the
  // camera only moves up and down and zooms there.
  let lockAzimuth = false;
  let moving = null;
  let idleTimer = 0;

  // Throw away leftover drag momentum (see BUG-002).
  const stopMomentum = () => { controls.enableDamping = false; controls.update(); controls.enableDamping = true; };

  const applyLimits = (view) => {
    const offset = view.position.clone().sub(view.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    const d = spherical.radius;
    controls.minDistance = d / 1.3;
    controls.maxDistance = d / 0.85;
    controls.minAzimuthAngle = spherical.theta - (lockAzimuth ? 0 : deg(35));
    controls.maxAzimuthAngle = spherical.theta + (lockAzimuth ? 0 : deg(35));
    controls.minPolarAngle = Math.max(0.05, spherical.phi - deg(10));
    controls.maxPolarAngle = Math.min(Math.PI - 0.05, spherical.phi + deg(10));
  };

  /** Under reduced motion the camera doesn't travel: the view dips out and
   *  back in over 200 ms and jumps at the darkest point (Design System §8). */
  const cut = (apply) => {
    const el = renderer.domElement.parentElement ?? renderer.domElement;
    if (typeof el.animate === 'function') el.animate([{ opacity: 1 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }], { duration: 200 });
    setTimeout(apply, typeof el.animate === 'function' ? 100 : 0);
  };

  /** Moves the camera (and its look-at target and panel offset) to a view.
   *  A move that interrupts another one continues with ease-out instead of
   *  starting again from standstill, so quick clicks don't hitch (T08.2). */
  const goTo = (view, { duration = 900, ease } = {}) => {
    const interrupted = Boolean(moving?.active);
    moving?.cancel();
    clearTimeout(idleTimer);
    stopMomentum();
    const from = { position: camera.position.clone(), target: controls.target.clone(), offsetPx: camera.userData.offsetPx ?? 0, offsetPy: camera.userData.offsetPy ?? 0 };
    controls.enabled = false;
    // Open the limits while moving; set the real ones when we arrive.
    Object.assign(controls, { minDistance: 0, maxDistance: Infinity, minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity, minPolarAngle: 0, maxPolarAngle: Math.PI });
    const finish = () => { applyLimits(view); controls.enabled = true; controls.update(); stopMomentum(); stage.invalidate(); };
    const place = (k) => {
      camera.position.lerpVectors(from.position, view.position, k);
      controls.target.lerpVectors(from.target, view.target, k);
      camera.lookAt(controls.target);
      setViewOffset(camera, from.offsetPx + ((view.offsetPx ?? 0) - from.offsetPx) * k, from.offsetPy + ((view.offsetPy ?? 0) - from.offsetPy) * k);
    };
    if (prefersReducedMotion()) {
      const handle = { active: true, cancelled: false, cancel() { handle.cancelled = true; handle.active = false; } };
      handle.done = new Promise((resolve) => cut(() => { if (!handle.cancelled) { place(1); finish(); } handle.active = false; resolve(); }));
      moving = handle;
      return handle.done;
    }
    const handle = tween(stage, {
      duration,
      ease: ease ?? (interrupted ? EASE.out : EASE.inOut),
      onUpdate: place,
      onDone: () => { handle.active = false; finish(); },
    });
    handle.active = true;
    const cancel = handle.cancel;
    handle.cancel = () => { handle.active = false; cancel(); };
    moving = handle;
    return handle.done;
  };

  const setView = (view, options) => { home = view; return goTo(view, options); };
  const reset = (options) => goTo(home, options); // same 900 ms as every other camera move (T08.2)

  controls.addEventListener('start', () => { clearTimeout(idleTimer); moving?.cancel(); controls.enabled = true; });
  controls.addEventListener('end', () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => reset(), idleReturnMs);
  });

  controls.target.copy(home.target);
  applyLimits(home);
  controls.update();

  const setAzimuthLock = (on) => {
    if (lockAzimuth === on) return;
    lockAzimuth = on;
    if (controls.enabled && !moving?.active) applyLimits(home);
  };

  return { controls, setView, reset, setAzimuthLock, getHome: () => home, dispose: () => { clearTimeout(idleTimer); controls.dispose(); } };
}
