import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DEFAULT_VIEW, setViewOffset } from './camera.js';
import { tween, prefersReducedMotion } from '../animation/tween.js';
import { EASE } from '../animation/easing.js';

const deg = THREE.MathUtils.degToRad;

/** How far the camera may zoom in. With a part open: 1.3×, towards the centre.
 *  In the overview: 7×, towards the cursor, so visitors can read the serial
 *  plate on the back (REQ-070, DEC-061). */
export const ZOOM_IN = Object.freeze({ part: 1.3, overview: 7 });
export const IDLE_RETURN_MS = 6000;
/** Reading up close gets more time before the camera flies back. */
export const CLOSE_RETURN_MS = 20000;

/**
 * Distance limits for a view.
 * @param {number} d distance from the camera to its target in that view
 * @param {boolean} overview whether the view is the overview
 * @returns {{ min: number, max: number, toCursor: boolean }}
 */
export const zoomLimits = (d, overview) => ({ min: d / (overview ? ZOOM_IN.overview : ZOOM_IN.part), max: d / 0.85, toCursor: overview });

/**
 * Whether the camera is closer than a part view would ever allow.
 * @param {number} distance current distance to the target
 * @param {number} homeDistance the home view's distance
 * @returns {boolean}
 */
export const isClose = (distance, homeDistance) => distance < homeDistance / ZOOM_IN.part - 1e-6;

/**
 * How long the camera waits without input before flying back home.
 * @param {number} distance current distance to the target
 * @param {number} homeDistance the home view's distance
 * @returns {number} milliseconds
 */
export const returnDelay = (distance, homeDistance) => (isClose(distance, homeDistance) ? CLOSE_RETURN_MS : IDLE_RETURN_MS);

/** Orbit within limits around the current "home" view: ±35° around, ±10° up
 *  and down, zoom 0.85×–1.3× (7× towards the cursor in the overview), no
 *  panning. After 6 s without input (20 s when zoomed in close) the camera
 *  eases back to home. setView() moves home (overview, a focused part, …). */
export function createControls(stage) {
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
  // camera only moves up and down and zooms there (closer, towards the cursor).
  let overview = false;
  let moving = null;
  let idleTimer = 0;

  // Throw away leftover drag momentum (see BUG-002).
  const stopMomentum = () => { controls.enableDamping = false; controls.update(); controls.enableDamping = true; };

  const applyLimits = (view) => {
    const offset = view.position.clone().sub(view.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    const zoom = zoomLimits(spherical.radius, overview);
    controls.minDistance = zoom.min;
    controls.maxDistance = zoom.max;
    controls.zoomToCursor = zoom.toCursor;
    controls.minAzimuthAngle = spherical.theta - (overview ? 0 : deg(35));
    controls.maxAzimuthAngle = spherical.theta + (overview ? 0 : deg(35));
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
    idleTimer = setTimeout(() => reset(), returnDelay(camera.position.distanceTo(controls.target), homeDistance()));
  });

  controls.target.copy(home.target);
  applyLimits(home);
  controls.update();

  /** Overview rules: no sideways orbit (the figure turns instead) and close zoom. */
  const setOverview = (on) => {
    if (overview === on) return;
    overview = on;
    if (controls.enabled && !moving?.active) applyLimits(home);
  };

  const homeDistance = () => home.position.distanceTo(home.target);
  /** True while the visitor has zoomed in past a part view's limit (reading the plate). */
  const zoomedIn = () => !moving?.active && isClose(camera.position.distanceTo(controls.target), homeDistance());

  return { controls, setView, reset, setOverview, zoomedIn, getHome: () => home, dispose: () => { clearTimeout(idleTimer); controls.dispose(); } };
}
