import * as THREE from 'three';

// Default overview framing for a 1.80 m figure standing at the origin.
export const DEFAULT_VIEW = Object.freeze({
  fov: 30,
  position: new THREE.Vector3(0, 1.05, 5.4),
  target: new THREE.Vector3(0, 0.92, 0),
});

export function createCamera(aspect) {
  const camera = new THREE.PerspectiveCamera(DEFAULT_VIEW.fov, aspect, 0.05, 50);
  camera.position.copy(DEFAULT_VIEW.position);
  camera.lookAt(DEFAULT_VIEW.target);
  camera.userData.offsetPx = 0;
  return camera;
}

/** Keep the whole figure in view on narrow (portrait) screens by widening the
 *  vertical field of view when the aspect ratio drops below 1. Re-applies the
 *  horizontal view offset (used to make room for the content panel). */
export function fitCamera(camera, width, height) {
  camera.aspect = width / height;
  camera.fov = camera.aspect < 1 ? Math.min(DEFAULT_VIEW.fov / camera.aspect ** 0.6, 52) : DEFAULT_VIEW.fov;
  camera.userData.size = { width, height };
  setViewOffset(camera, camera.userData.offsetPx ?? 0);
}

/** Shifts the picture left by `px` without moving the camera, so the focused
 *  part sits in the space left of the panel (Design System §4). */
export function setViewOffset(camera, px) {
  camera.userData.offsetPx = px;
  const size = camera.userData.size;
  if (size && Math.abs(px) > 0.5) camera.setViewOffset(size.width, size.height, px, 0, size.width, size.height);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}

/** How much room the panel takes on this screen (Design System §4 and §9). */
export function panelOffsetPx(width) {
  if (width >= 1024) return (Math.min(Math.max(width * 0.36, 380), width >= 1280 ? 440 : 380) + 32) / 2;
  if (width >= 768) return width / 4;
  return 0; // mobile: the panel is full-screen
}
