import * as THREE from 'three';
import { overviewBand, overviewView, panelOffsetPx } from '../scene/camera.js';

const deg = THREE.MathUtils.degToRad;

/** Camera framing per part (Interaction System): angle around the figure,
 *  angle from above, and distance. The arms are seen three-quarter from
 *  their own side; the brain from close up and slightly above. */
export const PART_VIEWS = Object.freeze({
  brain: { azimuth: 0, elevation: 12, distance: 1.2 }, // a little closer, so the open brain reads well (DEC-058)
  torso: { azimuth: 0, elevation: 4, distance: 2.5 }, // closer for the opened torso (F-05; was 3.4)
  leftArm: { azimuth: 26, elevation: 4, distance: 2.3 }, // closer, so the opened arm's bones read (F-05; was 3.4)
  rightArm: { azimuth: -26, elevation: 4, distance: 3.2 }, // closer, still room for the project objects (F-05; was 3.9)
  leftLeg: { azimuth: 18, elevation: -2, distance: 2.6 }, // closer for the opened leg (F-05; was 3.4)
  rightLeg: { azimuth: -18, elevation: -2, distance: 2.6 }, // closer for the opened leg (F-05; was 3.4)
});

const viewAround = (target, { azimuth, elevation, distance }) => ({
  target: target.clone(),
  position: target.clone().add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(distance, deg(90 - elevation), deg(azimuth)))),
});

/** centers: id -> function returning the world point to look at when selected.
 *  cover: on phones, how many pixels the panel card covers at the bottom (DEC-046);
 *  the part is framed in the space between the header and the card. */
export function computeView(state, centers, width, height, { cover = 0 } = {}) {
  if (state.mode === 'exploded') return overviewView(width, height, { explode: true });
  if (state.mode === 'selected' && centers[state.selected]) {
    const view = PART_VIEWS[state.selected];
    if (width < 768 && cover > 0 && height) {
      const top = overviewBand(width).top;
      const free = Math.max(160, height - top - cover);
      const distance = view.distance * Math.min(3, Math.max(1, (height * 0.85) / free));
      const offsetPy = Math.round(height / 2 - (top + height - cover) / 2);
      return { ...viewAround(centers[state.selected](), { ...view, distance }), offsetPx: 0, offsetPy };
    }
    return { ...viewAround(centers[state.selected](), view), offsetPx: panelOffsetPx(width), offsetPy: 0 };
  }
  return overviewView(width, height);
}
