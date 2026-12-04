import * as THREE from 'three';
import { fovFor, overviewBand, overviewView, panelOffsetPx } from '../scene/camera.js';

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

/** Each part's size when opened (metres: height, width), for framing it on phones (F-05):
 *  the slid-out part with its opened pieces (the right arm with its project objects). */
export const PART_SIZE = Object.freeze({
  brain: [0.45, 0.5], torso: [0.75, 0.8], leftArm: [0.9, 0.4], rightArm: [0.95, 0.5], leftLeg: [1.1, 0.5], rightLeg: [1.1, 0.5],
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
      // Fit the part's own size into the free band (about 85% of its height, 90% of the
      // screen's width), instead of only moving back: an opened arm framed from almost
      // 7 m was tiny (F-05). Never closer than the desktop view, never more than 3× it.
      const [h, w] = PART_SIZE[state.selected] ?? [1, 0.5];
      const t = Math.tan(THREE.MathUtils.degToRad(fovFor(width / height)) / 2);
      const fit = Math.max(h / (0.85 * (free / height) * 2 * t), w / (0.9 * 2 * t * (width / height)));
      const distance = Math.min(view.distance * 3, Math.max(view.distance, fit));
      const offsetPy = Math.round(height / 2 - (top + height - cover) / 2);
      return { ...viewAround(centers[state.selected](), { ...view, distance }), offsetPx: 0, offsetPy };
    }
    return { ...viewAround(centers[state.selected](), view), offsetPx: panelOffsetPx(width), offsetPy: 0 };
  }
  return overviewView(width, height);
}
