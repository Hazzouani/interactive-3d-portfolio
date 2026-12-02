import * as THREE from 'three';

// Default overview framing for a 1.80 m figure standing at the origin.
export const DEFAULT_VIEW = Object.freeze({
  fov: 30,
  position: new THREE.Vector3(0, 1.05, 5.4),
  target: new THREE.Vector3(0, 0.92, 0),
});

export function createCamera(aspect) {
  const camera = new THREE.PerspectiveCamera(DEFAULT_VIEW.fov, aspect, 0.1, 50);
  resetCamera(camera);
  return camera;
}

export function resetCamera(camera) {
  camera.position.copy(DEFAULT_VIEW.position);
  camera.lookAt(DEFAULT_VIEW.target);
}

/** Keep the whole figure in view on narrow (portrait) screens by widening the
 *  vertical field of view when the aspect ratio drops below 1. */
export function fitCamera(camera, width, height) {
  camera.aspect = width / height;
  camera.fov = camera.aspect < 1 ? Math.min(DEFAULT_VIEW.fov / camera.aspect ** 0.6, 52) : DEFAULT_VIEW.fov;
  camera.updateProjectionMatrix();
}
