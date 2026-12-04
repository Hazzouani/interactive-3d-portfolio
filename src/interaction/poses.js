import * as THREE from 'three';
import { EASE } from '../animation/easing.js';
import { prefersReducedMotion } from '../animation/tween.js';

/** How long the newly selected part waits while the previous one returns, so
 *  a switch reads as two movements instead of one jumble (Design System §7). */
export const SWITCH_OFFSET_MS = 200;

/** How far the arms step aside while the torso is open, so its halves can swing open (F-05). */
export const TORSO_ROOM_ARMS = 0.09;

/** How far an arm swings out from the shoulder (radians) while the leg on its side is
 *  open, so the opened leg's pieces and bones don't run into the hand (F-05). */
export const ARM_SWING = THREE.MathUtils.degToRad(30);

/** The swing of a part for a state (pure, unit-tested): only the arm beside an opened
 *  leg, outward (the left arm turns counterclockwise seen from the front, the right
 *  arm clockwise, about the front-to-back axis through the shoulder).
 * @param {string} id
 * @param {{ mode: string, selected: string | null }} state
 */
export function armSwing(id, state) {
  if (state.mode !== 'selected') return 0;
  if (id === 'leftArm' && state.selected === 'leftLeg') return ARM_SWING;
  if (id === 'rightArm' && state.selected === 'rightLeg') return -ARM_SWING;
  return 0;
}

/** The direction a part slides when it is selected (pure, unit-tested). A leg slides
 *  straight sideways: down and out, its foot sank under the floor, and with it the
 *  foot bones of the skeleton reveal (F-05). The explode view and the intro keep the
 *  model's own down-and-out direction.
 * @param {string} id
 * @param {THREE.Vector3} dir
 */
export function selectDirection(id, dir) {
  if (id !== 'leftLeg' && id !== 'rightLeg') return dir;
  const level = new THREE.Vector3(dir.x, 0, dir.z);
  return level.lengthSq() > 1e-9 ? level.normalize() : dir;
}

/** Moves the parts to where the current state wants them (Interaction System):
 *  hover lift, slide-out of the selected part, room around the torso, the
 *  full explode view. Every move is animated from wherever the part is now,
 *  so a new click mid-animation simply turns the motion around.
 *  onEvent('slide') fires when a part starts sliding out, onEvent('lock') when
 *  one clicks back into its socket (used for the opt-in sound, REQ-068). */
export function createPoses(stage, registry, { onEvent } = {}) {
  const entries = [];
  for (const [id, p] of registry.parts) {
    if (id === 'brain') continue;
    entries.push({ id, object: p.object, rest: p.rest.position.clone(), restQ: p.rest.quaternion.clone(), dir: p.explodeDir, selectDir: selectDirection(id, p.explodeDir), dist: p.explodeDist });
  }
  const brain = registry.parts.get('brain')?.object ?? null;
  const shell = registry.root.getObjectByName('headShell');
  const head = [brain, shell].filter(Boolean).map((object) => ({ object, rest: object.position.clone() }));
  const UP = new THREE.Vector3(0, 1, 0);

  const motions = new Map();
  const turns = new Map(); // object -> rotation motion (the arms' swing, F-05)
  const FRONT_TO_BACK = new THREE.Vector3(0, 0, 1);
  const step = (dt) => {
    for (const [object, m] of turns) {
      if (m.delay > 0) { m.delay -= dt; if (m.delay > 0) continue; }
      m.t = m.duration <= 0 ? 1 : Math.min(1, m.t + dt / m.duration);
      object.quaternion.slerpQuaternions(m.from, m.to, m.ease(m.t));
      if (m.t >= 1) turns.delete(object);
    }
    for (const [object, m] of motions) {
      if (m.delay > 0) { m.delay -= dt; if (m.delay > 0) continue; }
      if (!m.started) { m.started = true; if (m.kind === 'slide') onEvent?.('slide'); }
      m.t = m.duration <= 0 ? 1 : Math.min(1, m.t + dt / m.duration);
      object.position.lerpVectors(m.from, m.to, m.ease(m.t));
      if (m.t >= 1) {
        motions.delete(object);
        if (m.kind === 'return' && m.from.distanceTo(m.to) > 0.03) onEvent?.('lock');
      }
    }
    if (!motions.size && !turns.size) { stage.removeUpdater(step); return false; }
    return true;
  };
  const turnTo = (object, to, { duration, ease }) => {
    const current = turns.get(object);
    if (current ? current.to.equals(to) : object.quaternion.angleTo(to) < 1e-6) return;
    const reduced = prefersReducedMotion();
    turns.set(object, { from: object.quaternion.clone(), to, t: 0, duration: reduced ? 0 : duration, ease, delay: 0 });
    stage.addUpdater(step);
  };
  const moveTo = (object, to, { duration, ease, delay = 0, kind = 'move' }) => {
    const current = motions.get(object);
    if (current ? current.to.equals(to) : object.position.equals(to)) return;
    const reduced = prefersReducedMotion();
    motions.set(object, { from: object.position.clone(), to, t: 0, duration: reduced ? 0 : duration, ease, delay: reduced ? 0 : delay, kind, started: false });
    stage.addUpdater(step);
  };

  /** How far along its explode direction a part should be, and how to get there. */
  const amountFor = (e, state) => {
    if (state.mode === 'exploded') return { amount: e.id === 'torso' ? 0 : e.dist, duration: 800, ease: EASE.inOut };
    if (state.mode === 'selected') {
      if (state.selected === e.id) return { amount: e.dist, duration: 800, ease: EASE.inOut };
      // Make room; the arms a little more, for the torso's opening halves (DEC-081).
      if (state.selected === 'torso') return { amount: e.id === 'leftArm' || e.id === 'rightArm' ? TORSO_ROOM_ARMS : 0.03, duration: 800, ease: EASE.inOut };
    }
    if (state.hovered === e.id) return { amount: Math.min(0.025, e.dist * 0.4), duration: 300, ease: EASE.out };
    // Back into the socket: a little quicker, with the lock settle (Design System §7, "Returning").
    return { amount: 0, duration: 600, ease: EASE.lock };
  };

  let lastSelected = null;

  return {
    apply(state) {
      const switching = state.mode === 'selected' && lastSelected !== null && lastSelected !== state.selected;
      for (const e of entries) {
        const { amount, duration, ease } = amountFor(e, state);
        const kind = amount === 0 ? 'return' : amount >= 0.05 ? 'slide' : 'move';
        const delay = switching && e.id === state.selected ? SWITCH_OFFSET_MS : 0;
        const dir = state.mode === 'selected' && state.selected === e.id ? e.selectDir : e.dir;
        moveTo(e.object, e.rest.clone().addScaledVector(dir, amount), { duration, ease, delay, kind });
        if (e.id === 'leftArm' || e.id === 'rightArm') {
          const angle = armSwing(e.id, state);
          const to = new THREE.Quaternion().setFromAxisAngle(FRONT_TO_BACK, angle).multiply(e.restQ);
          turnTo(e.object, to, angle ? { duration: 800, ease: EASE.inOut } : { duration: 600, ease: EASE.lock });
        }
      }
      const headUp = state.mode === 'exploded' ? 0.08 : state.mode === 'selected' && state.selected === 'torso' ? 0.03 : 0;
      for (const h of head) {
        const extra = h.object === brain && state.hovered === 'brain' && state.mode !== 'selected' ? 0.01 : 0;
        moveTo(h.object, h.rest.clone().addScaledVector(UP, headUp + extra), { duration: 800, ease: headUp ? EASE.inOut : EASE.lock });
      }
      lastSelected = state.mode === 'selected' ? state.selected : null;
    },
    /** Where a part's origin (its joint) ends up when fully slid out. */
    explodedPosition(id) {
      const e = entries.find((x) => x.id === id);
      return e ? e.rest.clone().addScaledVector(e.selectDir, e.dist) : null;
    },
    isMoving: () => motions.size > 0 || turns.size > 0,
  };
}
