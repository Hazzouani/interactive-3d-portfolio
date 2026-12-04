import * as THREE from 'three';
import { loadModel, MODEL_URLS } from '../model/loader.js';
import { tween, prefersReducedMotion } from '../animation/tween.js';
import { EASE } from '../animation/easing.js';

// How far each head panel slides away from the brain (DEC-058): left goes left,
// right goes right, back goes back (three.js axes: the face looks toward +z).
// The back panel goes further (14 cm instead of 8, DEC-089): at 8 cm it cut through
// the skull cap that tilts back when the head opens (F-05).
export const SLIDE = Object.freeze({ headShell_L: [-0.08, 0, 0], headShell_R: [0.08, 0, 0], headShell_back: [0, 0, -0.14] });
/** How see-through the head panels get while the brain is open (the body stays solid). */
export const FADE = 0.62;
/** A faint glow on the brain's own colors while it's open: "highlighted just a tiny bit". */
const GLOW = 0.18;

/** Brain hatch: the head opens and the detailed brain swaps in (REQ-033,
 *  REQ-043, REQ-066). The panels slide outward and fade a little, and the brain
 *  shows its own colors with a faint glow; the body stays solid (DEC-058). The
 *  detailed brain is only downloaded the first time the brain is selected. */
export function createHatch(stage, registry, { onProgress } = {}) {
  const panels = Object.keys(SLIDE).map((name) => registry.root.getObjectByName(name)).filter(Boolean);
  const rest = new Map(panels.map((p) => [p, p.position.clone()]));
  const brain = registry.parts.get('brain')?.object;
  const simpleGeometry = brain?.geometry;
  const simpleMaterial = brain?.material;
  let detailGeometry = null;
  let detailMaterial = null;
  let loading = null;
  let openness = 0;
  let anim = null;

  // The head panels' materials (their own copies, not the body's), with their
  // opacity, so they can fade and come back.
  let faded = null;
  const fadeable = () => {
    if (faded) return faded;
    faded = new Map();
    for (const p of panels) p.traverse((o) => {
      if (!o.isMesh || o.userData.isOutline) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m && !faded.has(m)) faded.set(m, { opacity: m.opacity, transparent: m.transparent });
      }
    });
    return faded;
  };

  const setOpenness = (k) => {
    openness = k;
    for (const p of panels) {
      const [x, y, z] = SLIDE[p.name];
      p.position.copy(rest.get(p)).add(new THREE.Vector3(x * k, y * k, z * k));
    }
    for (const [m, was] of fadeable()) {
      m.opacity = was.opacity * (1 - (1 - FADE) * k);
      m.transparent = was.transparent || k > 0;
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
        // Its own colors (the model's texture), with a faint glow of the same colors.
        if (detail.material?.map) {
          detailMaterial = detail.material.clone();
          detailMaterial.emissive = new THREE.Color(0xffffff);
          detailMaterial.emissiveMap = detailMaterial.map;
          detailMaterial.emissiveIntensity = GLOW;
        }
        return detailGeometry;
      })
      .catch((error) => { console.warn('[brain] detailed brain unavailable, keeping the simple one:', error.message); return null; });
    return loading;
  };

  return {
    async open() {
      anim?.cancel();
      if (prefersReducedMotion()) setOpenness(1);
      else { const start = openness; anim = tween(stage, { duration: 600, ease: EASE.inOut, onUpdate: (k) => setOpenness(start + (1 - start) * k) }); }
      const geometry = await loadDetail();
      if (geometry && brain && this.isOpen) {
        brain.geometry = geometry;
        if (detailMaterial) brain.material = detailMaterial;
        stage.invalidate();
      }
    },
    close() {
      anim?.cancel();
      this.isOpen = false;
      if (brain && simpleGeometry) { brain.geometry = simpleGeometry; brain.material = simpleMaterial; }
      if (prefersReducedMotion()) { setOpenness(0); return; }
      const start = openness;
      anim = tween(stage, { duration: 500, ease: EASE.lock, onUpdate: (k) => setOpenness(start * (1 - k)) });
    },
    set(open) { if (open && !this.isOpen) { this.isOpen = true; this.open(); } else if (!open && this.isOpen) this.close(); },
    isOpen: false,
    get openness() { return openness; },
  };
}
