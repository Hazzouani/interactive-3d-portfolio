import * as THREE from 'three';
import { EASE } from '../animation/easing.js';
import { prefersReducedMotion } from '../animation/tween.js';

/** Moves the parts to where the current state wants them (Interaction System):
 *  hover lift, slide-out of the selected part, room around the torso, the
 *  full explode view. Every move is animated from wherever the part is now,
 *  so a new click mid-animation simply turns the motion around. */
export function createPoses(stage, registry) {
  const entries = [];
  for (const [id, p] of registry.parts) {
    if (id === 'brain') continue;
    entries.push({ id, object: p.object, rest: p.rest.position.clone(), dir: p.explodeDir, dist: p.explodeDist });
  }
  const brain = registry.parts.get('brain')?.object ?? null;
  const shell = registry.root.getObjectByName('headShell');
  const head = [brain, shell].filter(Boolean).map((object) => ({ object, rest: object.position.clone() }));
  const UP = new THREE.Vector3(0, 1, 0);

  const motions = new Map();
  const step = (dt) => {
    for (const [object, m] of motions) {
      m.t = m.duration <= 0 ? 1 : Math.min(1, m.t + dt / m.duration);
      object.position.lerpVectors(m.from, m.to, m.ease(m.t));
      if (m.t >= 1) motions.delete(object);
    }
    if (!motions.size) { stage.removeUpdater(step); return false; }
    return true;
  };
  const moveTo = (object, to, duration, ease) => {
    const current = motions.get(object);
    if (current ? current.to.equals(to) : object.position.equals(to)) return;
    motions.set(object, { from: object.position.clone(), to, t: 0, duration: prefersReducedMotion() ? 0 : duration, ease });
    stage.addUpdater(step);
  };

  /** How far along its explode direction a part should be, and how to get there. */
  const amountFor = (e, state) => {
    if (state.mode === 'exploded') return { amount: e.id === 'torso' ? 0 : e.dist, duration: 800, ease: EASE.inOut };
    if (state.mode === 'selected') {
      if (state.selected === e.id) return { amount: e.dist, duration: 800, ease: EASE.inOut };
      if (state.selected === 'torso') return { amount: 0.03, duration: 800, ease: EASE.inOut }; // make room
    }
    if (state.hovered === e.id) return { amount: Math.min(0.025, e.dist * 0.4), duration: 300, ease: EASE.out };
    return { amount: 0, duration: 800, ease: EASE.lock };
  };

  return {
    apply(state) {
      for (const e of entries) {
        const { amount, duration, ease } = amountFor(e, state);
        moveTo(e.object, e.rest.clone().addScaledVector(e.dir, amount), amount === 0 && state.hovered !== e.id ? 600 : duration, ease);
      }
      const headUp = state.mode === 'exploded' ? 0.08 : state.mode === 'selected' && state.selected === 'torso' ? 0.03 : 0;
      for (const h of head) {
        const extra = h.object === brain && state.hovered === 'brain' && state.mode !== 'selected' ? 0.01 : 0;
        moveTo(h.object, h.rest.clone().addScaledVector(UP, headUp + extra), 800, headUp ? EASE.inOut : EASE.lock);
      }
    },
    /** Where a part's origin (its joint) ends up when fully slid out. */
    explodedPosition(id) {
      const e = entries.find((x) => x.id === id);
      return e ? e.rest.clone().addScaledVector(e.dir, e.dist) : null;
    },
    isMoving: () => motions.size > 0,
  };
}
