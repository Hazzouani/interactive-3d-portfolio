import * as THREE from 'three';
import { loadModel, MODEL_URLS } from '../model/loader.js';
import { tween, prefersReducedMotion } from '../animation/tween.js';
import { EASE } from '../animation/easing.js';

const deg = THREE.MathUtils.degToRad;
// How far each panel swings open around its hinge (REQ-066).
const OPEN = { headShell_L: ['y', -65], headShell_R: ['y', 65], headShell_back: ['x', -40] };

/** Brain hatch: the glass head opens and the detailed brain swaps in
 *  (REQ-033, REQ-043, REQ-066). The detailed brain is only downloaded the
 *  first time the brain is selected. */
export function createHatch(stage, registry, { onProgress } = {}) {
  const panels = Object.keys(OPEN).map((name) => registry.root.getObjectByName(name)).filter(Boolean);
  const rest = new Map(panels.map((p) => [p, p.quaternion.clone()]));
  const brain = registry.parts.get('brain')?.object;
  const simpleGeometry = brain?.geometry;
  let detailGeometry = null;
  let loading = null;
  let openness = 0;
  let anim = null;

  const setOpenness = (k) => {
    openness = k;
    for (const p of panels) {
      const [axis, angle] = OPEN[p.name];
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, 0), deg(angle) * k);
      p.quaternion.copy(rest.get(p)).multiply(q);
    }
    stage.invalidate();
  };

  const loadDetail = () => {
    if (!brain) return Promise.resolve(null);
    loading ??= loadModel(MODEL_URLS.brainDetail, (p) => onProgress?.(p))
      .then((gltf) => {
        const detail = gltf.scene.getObjectByName('brainDetail');
        if (!detail) throw new Error('brainDetail not found in brain-detail.glb');
        gltf.scene.updateMatrixWorld(true);
        brain.updateMatrixWorld(true);
        // Bake the detailed brain into the simple brain's own space so it swaps in place.
        detailGeometry = detail.geometry.clone().applyMatrix4(brain.matrixWorld.clone().invert().multiply(detail.matrixWorld));
        return detailGeometry;
      })
      .catch((error) => { console.warn('[brain] detailed brain unavailable, keeping the simple one:', error.message); return null; });
    return loading;
  };

  return {
    async open() {
      anim?.cancel();
      if (prefersReducedMotion()) { for (const p of panels) p.visible = false; }
      else { const start = openness; anim = tween(stage, { duration: 500, ease: EASE.inOut, onUpdate: (k) => setOpenness(start + (1 - start) * k) }); }
      const geometry = await loadDetail();
      if (geometry && brain && this.isOpen) { brain.geometry = geometry; stage.invalidate(); }
    },
    close() {
      anim?.cancel();
      this.isOpen = false;
      if (brain && simpleGeometry) brain.geometry = simpleGeometry;
      if (prefersReducedMotion()) { for (const p of panels) p.visible = true; setOpenness(0); return; }
      const start = openness;
      anim = tween(stage, { duration: 500, ease: EASE.lock, onUpdate: (k) => setOpenness(start * (1 - k)) });
    },
    set(open) { if (open && !this.isOpen) { this.isOpen = true; this.open(); } else if (!open && this.isOpen) this.close(); },
    isOpen: false,
    get openness() { return openness; },
  };
}
