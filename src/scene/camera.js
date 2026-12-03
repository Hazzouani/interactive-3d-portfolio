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

/** The vertical field of view for a screen shape: wider on narrow (portrait)
 *  screens, so close-ups of a part keep their sides in view. */
export const fovFor = (aspect) => (aspect < 1 ? Math.min(DEFAULT_VIEW.fov / aspect ** 0.6, 52) : DEFAULT_VIEW.fov);

/** Applies the field of view for this screen and re-applies the view offsets
 *  (the room for the content panel, and the vertical centering). */
export function fitCamera(camera, width, height) {
  camera.aspect = width / height;
  camera.fov = fovFor(camera.aspect);
  camera.userData.size = { width, height };
  setViewOffset(camera, camera.userData.offsetPx ?? 0, camera.userData.offsetPy ?? 0);
}

/** Shifts the picture without moving the camera: left by `px`, so the focused
 *  part sits in the space left of the panel (Design System §4), and up by `py`,
 *  so the figure sits in the middle of the space between header and controls. */
export function setViewOffset(camera, px, py = 0) {
  camera.userData.offsetPx = px;
  camera.userData.offsetPy = py;
  const size = camera.userData.size;
  if (size && (Math.abs(px) > 0.5 || Math.abs(py) > 0.5)) camera.setViewOffset(size.width, size.height, px, py, size.width, size.height);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}

/** The figure's size in metres, with the glass head and the A-pose arms
 *  (hand to hand, measured on screen in Phase 9). */
export const FIGURE = Object.freeze({ height: 1.86, width: 1.4 });

/** The part of the screen the figure may use in the overview: below the name,
 *  contact and sound toggle, above the hint and controls (and the phone bar). */
export const overviewBand = (width) => (width < 768 ? { top: 104, bottom: 132 } : { top: 92, bottom: 76 });

/** The overview and explode framing for a screen (Design System §9, DEC-043).
 *  Portrait screens move the camera closer, so the figure fills the band
 *  instead of floating small in the middle; short landscape screens move it
 *  back so the figure fits between header and controls. Large landscape
 *  screens keep the approved desktop framing. */
export function overviewView(width, height, { explode = false } = {}) {
  const target = DEFAULT_VIEW.target.clone();
  const toCamera = DEFAULT_VIEW.position.clone().sub(target);
  const base = toCamera.length() * (explode ? 1.15 : 1);
  toCamera.normalize();
  if (!(width > 0 && height > 0)) {
    const position = explode ? target.clone().lerp(DEFAULT_VIEW.position, 1.15) : DEFAULT_VIEW.position.clone();
    return { target, position, offsetPx: 0, offsetPy: 0 };
  }
  const aspect = width / height;
  const t = Math.tan(THREE.MathUtils.degToRad(fovFor(aspect)) / 2);
  const band = overviewBand(width);
  const bandHeight = Math.max(120, height - band.top - band.bottom);
  const fill = explode ? 0.74 : 0.9;
  const spread = explode ? 1.25 : 1; // the parts spread out when exploded; labels clamp to the screen
  const fitted = Math.max((FIGURE.height * height) / (2 * t * fill * bandHeight), (FIGURE.width * spread) / (2 * t * aspect * fill));
  const distance = !explode && aspect < 1 ? fitted : Math.max(base, fitted);
  if (Math.abs(distance - base) <= 1e-3) {
    // No re-framing needed: the approved desktop positions, exactly as before.
    const position = explode ? target.clone().lerp(DEFAULT_VIEW.position, 1.15) : DEFAULT_VIEW.position.clone();
    return { target, position, offsetPx: 0, offsetPy: 0 };
  }
  const offsetPy = Math.round(height / 2 - (band.top + height - band.bottom) / 2);
  return { target, position: target.clone().addScaledVector(toCamera, distance), offsetPx: 0, offsetPy };
}

/** How much room the panel takes on this screen (Design System §4 and §9). */
export function panelOffsetPx(width) {
  if (width >= 1024) return (Math.min(Math.max(width * 0.36, 380), width >= 1280 ? 440 : 380) + 32) / 2;
  if (width >= 768) return width / 4;
  return 0; // mobile: the panel is full-screen
}
