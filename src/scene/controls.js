import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DEFAULT_VIEW } from './camera.js';
import { tween, prefersReducedMotion } from '../animation/tween.js';

const deg = THREE.MathUtils.degToRad;

/** Drag to rotate within limits (±35° around, ±10° up/down), scroll or pinch to
 *  zoom between 0.85× and 1.3×, no panning. After 6 s without input the camera
 *  eases back to the front view (User Flow §4). */
export function createControls(stage, { idleReturnMs = 6000 } = {}) {
  const { camera, renderer } = stage;
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(DEFAULT_VIEW.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.rotateSpeed = 0.6;
  const distance = DEFAULT_VIEW.position.distanceTo(DEFAULT_VIEW.target);
  controls.minDistance = distance / 1.3;
  controls.maxDistance = distance / 0.85;
  controls.minAzimuthAngle = deg(-35);
  controls.maxAzimuthAngle = deg(35);
  controls.update();
  const polar = controls.getPolarAngle();
  controls.minPolarAngle = polar - deg(10);
  controls.maxPolarAngle = polar + deg(10);

  controls.addEventListener('change', stage.invalidate);
  stage.addUpdater(() => controls.update()); // keeps frames coming while damping settles

  let idleTimer = 0;
  let returning = null;
  // Throw away leftover drag momentum. When a drag hits the rotation limit, the
  // damping keeps a frozen "spin" that would otherwise push the camera back out.
  const stopMomentum = () => { controls.enableDamping = false; controls.update(); controls.enableDamping = true; };

  const reset = ({ animate = !prefersReducedMotion() } = {}) => {
    returning?.cancel();
    stopMomentum();
    const from = camera.position.clone();
    const to = DEFAULT_VIEW.position.clone();
    if (!animate || from.distanceTo(to) < 1e-3) {
      camera.position.copy(to); controls.update(); stage.invalidate(); return Promise.resolve();
    }
    returning = tween(stage, {
      duration: 1200,
      onUpdate: (k) => { camera.position.lerpVectors(from, to, k); },
      onDone: stopMomentum,
    });
    return returning.done;
  };
  controls.addEventListener('start', () => { clearTimeout(idleTimer); returning?.cancel(); });
  controls.addEventListener('end', () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => reset(), idleReturnMs);
  });

  return { controls, reset, dispose: () => { clearTimeout(idleTimer); controls.dispose(); } };
}
