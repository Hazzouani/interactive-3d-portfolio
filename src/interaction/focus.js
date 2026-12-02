import * as THREE from 'three';
import { DEFAULT_VIEW, panelOffsetPx } from '../scene/camera.js';

const deg = THREE.MathUtils.degToRad;

/** Camera framing per part (Interaction System): angle around the figure,
 *  angle from above, and distance. The arms are seen three-quarter from
 *  their own side; the brain from close up and slightly above. */
export const PART_VIEWS = Object.freeze({
  brain: { azimuth: 0, elevation: 12, distance: 1.5 },
  torso: { azimuth: 0, elevation: 4, distance: 3.4 },
  leftArm: { azimuth: 26, elevation: 4, distance: 3.4 },
  rightArm: { azimuth: -26, elevation: 4, distance: 3.9 },
  leftLeg: { azimuth: 18, elevation: -2, distance: 3.4 },
  rightLeg: { azimuth: -18, elevation: -2, distance: 3.4 },
});

const viewAround = (target, { azimuth, elevation, distance }) => ({
  target: target.clone(),
  position: target.clone().add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(distance, deg(90 - elevation), deg(azimuth)))),
});

/** centers: id -> function returning the world point to look at when selected. */
export function computeView(state, centers, width) {
  if (state.mode === 'exploded') {
    const position = DEFAULT_VIEW.target.clone().lerp(DEFAULT_VIEW.position, 1.15);
    return { target: DEFAULT_VIEW.target.clone(), position, offsetPx: 0 };
  }
  if (state.mode === 'selected' && centers[state.selected]) {
    return { ...viewAround(centers[state.selected](), PART_VIEWS[state.selected]), offsetPx: panelOffsetPx(width) };
  }
  return { target: DEFAULT_VIEW.target.clone(), position: DEFAULT_VIEW.position.clone(), offsetPx: 0 };
}
