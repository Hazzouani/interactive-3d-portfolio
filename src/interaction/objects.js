import * as THREE from 'three';
import { loadModel, MODEL_URLS } from '../model/loader.js';
import { getProjects } from '../content/index.js';
import { EASE } from '../animation/easing.js';
import { prefersReducedMotion } from '../animation/tween.js';

/** Project objects (REQ-069): one low-poly object per visible project fans out
 *  of the right hand when the right arm is selected. A project without an
 *  object model simply has none (its tile still exists in the panel). */
export function createProjectObjects(stage, { tokens, handPosition }) {
  const group = new THREE.Group();
  group.name = 'projectObjects';
  group.visible = false;
  stage.scene.add(group);
  let items = null; // [{ project, pivot, materials }]
  let loading = null;
  let shown = false;
  const motions = new Map();

  const load = () => {
    loading ??= loadModel(MODEL_URLS.projectObjects).then((gltf) => {
      items = [];
      for (const project of getProjects()) {
        const source = gltf.scene.getObjectByName(project.object);
        if (!source) continue;
        const object = source.clone(true);
        object.position.set(0, 0, 0);
        const box = new THREE.Box3().setFromObject(object);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const pivot = new THREE.Group();
        pivot.name = `project:${project.id}`;
        pivot.userData.projectId = project.id;
        object.position.sub(center);
        pivot.add(object);
        const scale = 0.13 / Math.max(size.x, size.y, size.z, 1e-3);
        pivot.userData.baseScale = scale;
        // Objects marked `colors: original` in the model file keep their own colors
        // (DEC-055); any other object gets the figure's dark facets. Each object
        // gets its own copies, so it can fade on its own when another is chosen.
        const facet = new THREE.MeshStandardMaterial({ color: tokens.facet, roughness: 0.75, metalness: 0, flatShading: true });
        const keep = source.userData?.colors === 'original';
        const materials = [];
        pivot.traverse((o) => {
          if (!o.isMesh || o.userData.isOutline) return;
          const list = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => {
            const copy = (keep && m ? m : facet).clone();
            copy.transparent = true; copy.opacity = 1;
            materials.push(copy);
            return copy;
          });
          o.material = Array.isArray(o.material) ? list : list[0];
        });
        group.add(pivot);
        items.push({ project, pivot, materials });
      }
      return items;
    }).catch((error) => { console.warn('[objects] project objects unavailable:', error.message); items = []; return items; });
    return loading;
  };

  const step = (dt) => {
    for (const [pivot, m] of motions) {
      m.t = Math.min(1, m.t + Math.max(0, dt - m.delay) / m.duration);
      m.delay = Math.max(0, m.delay - dt);
      const k = m.ease(m.t);
      pivot.position.lerpVectors(m.from, m.to, k);
      pivot.scale.setScalar(m.fromScale + (m.toScale - m.fromScale) * k);
      if (m.t >= 1) motions.delete(pivot);
    }
    if (!motions.size) { stage.removeUpdater(step); if (!shown) group.visible = false; return false; }
    return true;
  };

  const slots = (n, hand) => {
    // An arc below and outside the right hand (screen-left), 0.34 m out.
    return Array.from({ length: n }, (_, i) => {
      const a = THREE.MathUtils.degToRad(n === 1 ? 225 : 195 + (i * 80) / (n - 1));
      return hand.clone().add(new THREE.Vector3(Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0.08));
    });
  };

  return {
    async show(focusProject = null, hovered = null) {
      shown = true;
      await load();
      if (!shown || !items.length) return;
      const hand = handPosition();
      const targets = slots(items.length, hand);
      group.visible = true;
      items.forEach((item, i) => {
        const { pivot } = item;
        if (!motions.has(pivot) && pivot.scale.x < 1e-4) pivot.position.copy(hand);
        const lift = hovered === item.project.id || focusProject === item.project.id ? 0.04 : 0;
        const to = targets[i].clone().add(new THREE.Vector3(0, lift, lift));
        const reduced = prefersReducedMotion();
        motions.set(pivot, { from: pivot.position.clone(), to, fromScale: pivot.scale.x, toScale: pivot.userData.baseScale, t: 0, duration: reduced ? 1 : 450, delay: reduced || pivot.scale.x > 1e-4 ? 0 : i * 80, ease: EASE.out });
        const opacity = focusProject && focusProject !== item.project.id ? 0.4 : 1;
        for (const m of item.materials) m.opacity = opacity;
      });
      stage.addUpdater(step);
    },
    hide() {
      if (!shown) return;
      shown = false;
      if (!items) return;
      const hand = handPosition();
      items.forEach(({ pivot }, i) => {
        motions.set(pivot, { from: pivot.position.clone(), to: hand.clone(), fromScale: pivot.scale.x, toScale: 0.0001, t: 0, duration: prefersReducedMotion() ? 1 : 350, delay: i * 40, ease: EASE.inOut });
      });
      stage.addUpdater(step);
    },
    group,
    anchorOf(projectId) {
      const item = items?.find((i) => i.project.id === projectId);
      return item ? item.pivot.getWorldPosition(new THREE.Vector3()) : null;
    },
    meshesOf(projectId) {
      const item = items?.find((i) => i.project.id === projectId);
      const out = []; item?.pivot.traverse((o) => o.isMesh && out.push(o)); return out;
    },
  };
}
