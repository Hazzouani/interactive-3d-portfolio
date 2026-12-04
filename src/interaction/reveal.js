import * as THREE from 'three';
import { loadModel, MODEL_URLS } from '../model/loader.js';
import { blenderToThree } from '../model/parts.js';
import { EASE } from '../animation/easing.js';
import { prefersReducedMotion } from '../animation/tween.js';
import { SWITCH_OFFSET_MS } from './poses.js';
import { param } from '../utils/params.js';

/** Skeleton reveal timing (F-05 §6). The pieces start opening while the part's
 *  slide-out (800 ms) finishes, each PIECE_MS long and STAGGER_MS after the one
 *  before; closing runs the same timeline backwards, CLOSE_SPEED times faster. */
export const REVEAL = Object.freeze({ DELAY_MS: 500, PIECE_MS: 500, STAGGER_MS: 70, CLOSE_SPEED: 1.4 });

/** Sections that open: all six (the left arm was the prototype, F-05 Q5). */
export const REVEAL_SECTIONS = Object.freeze(['brain', 'torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg']);
/** The head doesn't slide out: its skull cap tilts back together with the head panels
 *  (hatch.js), so it starts at once; the others wait for their part's slide-out. */
const DELAY_MS = Object.freeze({ brain: 0 });

/** How a shell piece opens, from its glTF extras (Blender axes, DEC-078):
 *  { kind: 'slide', offset } or { kind: 'hinge', pivot, axis, angle (radians) }, or null.
 * @param {Record<string, any>} data
 */
export function panelMotion(data = {}) {
  if (Array.isArray(data.panel_dir) && typeof data.panel_dist === 'number') {
    return { kind: 'slide', offset: new THREE.Vector3(...blenderToThree(data.panel_dir)).normalize().multiplyScalar(data.panel_dist) };
  }
  if (Array.isArray(data.panel_hinge) && Array.isArray(data.panel_axis) && typeof data.panel_angle === 'number') {
    return {
      kind: 'hinge',
      pivot: new THREE.Vector3(...blenderToThree(data.panel_hinge)),
      axis: new THREE.Vector3(...blenderToThree(data.panel_axis)).normalize(),
      angle: THREE.MathUtils.degToRad(data.panel_angle),
    };
  }
  return null;
}

const q = new THREE.Quaternion();
/** Puts a piece at openness k (0 closed … 1 open), always computed from its stored
 *  rest pose, so repeated or interrupted moves can never drift (F-05 §6).
 * @param {THREE.Object3D} object
 * @param {{ position: THREE.Vector3, quaternion: THREE.Quaternion }} rest
 * @param {ReturnType<typeof panelMotion>} motion
 * @param {number} k
 */
export function placePanel(object, rest, motion, k) {
  if (motion.kind === 'slide') {
    object.position.copy(rest.position).addScaledVector(motion.offset, k);
    object.quaternion.copy(rest.quaternion);
  } else {
    q.setFromAxisAngle(motion.axis, motion.angle * k);
    object.position.copy(rest.position).sub(motion.pivot).applyQuaternion(q).add(motion.pivot);
    object.quaternion.copy(q).multiply(rest.quaternion);
  }
}

/** How far piece number `order` is (0–1, not eased) at `time` ms into its section's opening. */
export const pieceProgress = (time, order) => THREE.MathUtils.clamp((time - order * REVEAL.STAGGER_MS) / REVEAL.PIECE_MS, 0, 1);
/** How long a section with pieces numbered 0…maxOrder takes to open completely. */
export const sectionLength = (maxOrder) => maxOrder * REVEAL.STAGGER_MS + REVEAL.PIECE_MS;

/** The skeleton reveal (F-05): when a part is selected, its shell pieces open one
 *  after another and its bones show; leaving closes them again. Follows the store
 *  through set() (no state of its own beyond the animation). Bones are look-only:
 *  never picked, outlined, shadowed or part of the ghost. If skeleton.glb is
 *  missing, nothing opens and the part behaves as before (SK-R10). */
export function createReveal(stage, registry, { onChange } = {}) {
  const piecesUnder = (root) => {
    const out = [];
    root.traverse((o) => {
      const motion = panelMotion(o.userData);
      if (!motion || o === root) return;
      out.push({ object: o, motion, order: o.userData.panel_order ?? 0, rest: { position: o.position.clone(), quaternion: o.quaternion.clone() } });
    });
    return out;
  };
  const lengthOf = (pieces) => (pieces.length ? sectionLength(Math.max(...pieces.map((p) => p.order))) : REVEAL.PIECE_MS);

  const sections = new Map();
  for (const id of REVEAL_SECTIONS) {
    // The head's bones hang under the head shell (which moves with the head); the
    // others under their part, so they slide out with it.
    const holder = id === 'brain' ? registry.root.getObjectByName('headShell') : registry.parts.get(id)?.object;
    if (!holder) continue;
    const rest = new THREE.Matrix4().compose(holder.position, holder.quaternion, holder.scale); // the model is at rest now
    const pieces = piecesUnder(holder);
    sections.set(id, { id, holder, rest, pieces, length: lengthOf(pieces), time: 0, target: 0, wait: 0, bones: null, labels: new Map() });
  }

  let loading = null;
  let failed = false;
  const material = new THREE.MeshStandardMaterial({
    name: 'bone', color: stage.tokens.bone || '#efe8da', roughness: 0.8, metalness: 0, flatShading: true,
    // A faint glow in the bones' own colour instead of a light inside the body (DEC-076).
    emissive: stage.tokens.bone || '#efe8da', emissiveIntensity: 0.12,
    // Both sides: the skull cap and the cut skull are single surfaces; seen from inside
    // they would otherwise vanish (and the engraving inside the cap with them).
    side: THREE.DoubleSide,
  });
  // The signature engraved inside the skull cap (DEC-088): dark letters, like the figure.
  const textMaterial = new THREE.MeshStandardMaterial({ name: 'bone_text', color: stage.tokens.facet || '#2a2f38', roughness: 0.75, metalness: 0, flatShading: true, side: THREE.DoubleSide });

  /** Moves each section's bones under its part, using the part's rest pose: the
   *  skeleton can arrive while a part is slid out or the figure is turning. */
  const attach = (gltf) => {
    gltf.scene.updateMatrixWorld(true);
    for (const section of sections.values()) {
      const bones = gltf.scene.getObjectByName(`bones_${section.id}`);
      if (!bones) continue;
      bones.removeFromParent();
      bones.matrix.copy(section.rest.clone().invert().multiply(bones.matrixWorld));
      bones.matrix.decompose(bones.position, bones.quaternion, bones.scale);
      bones.traverse((o) => {
        o.userData.isBone = true;
        o.raycast = () => {};
        if (o.isMesh) { o.material = o.material?.name === 'bone_text' ? textMaterial : material; o.castShadow = false; o.receiveShadow = false; }
        if (o.userData.label) section.labels.set(o.userData.label, o);
      });
      // Pieces inside the skeleton itself: the skull cap (DEC-074).
      section.pieces.push(...piecesUnder(bones));
      const wasOpening = section.target > 0;
      section.length = lengthOf(section.pieces);
      if (wasOpening) section.target = section.length;
      bones.visible = section.time > 0;
      section.holder.add(bones);
      section.bones = bones;
    }
  };

  const load = () => {
    const url = param('skeleton') === 'missing' ? `${MODEL_URLS.skeleton}.missing` : MODEL_URLS.skeleton; // dev test switch
    loading ??= loadModel(url)
      .then((gltf) => {
        attach(gltf);
        for (const s of sections.values()) {
          if (!s.target) continue;
          // Under reduced motion a section that was waiting for the bones jumps open.
          if (prefersReducedMotion()) { s.time = s.target; s.wait = 0; apply(s); onChange?.(); } else stage.addUpdater(step);
        }
        stage.invalidate();
      })
      .catch((error) => { failed = true; console.warn('[skeleton] not available, parts stay closed:', error.message); });
    return loading;
  };

  const apply = (section) => {
    for (const piece of section.pieces) placePanel(piece.object, piece.rest, piece.motion, EASE.inOut(pieceProgress(section.time, piece.order)));
    if (section.bones) section.bones.visible = section.time > 0;
  };

  const step = (dt) => {
    let moving = false;
    for (const s of sections.values()) {
      if (s.time === s.target) continue;
      if (!s.bones) { if (s.target === 0) { s.time = 0; apply(s); } continue; } // opens once the bones are here
      const wasOpen = s.time >= s.length;
      if (s.target > s.time) {
        if (s.wait > 0) { s.wait -= dt; moving = true; continue; }
        s.time = Math.min(s.target, s.time + dt);
      } else {
        s.time = Math.max(s.target, s.time - dt * REVEAL.CLOSE_SPEED);
      }
      apply(s);
      if ((s.time >= s.length) !== wasOpen) onChange?.();
      moving = true;
    }
    stage.invalidate();
    if (!moving) { stage.removeUpdater(step); return false; }
    return true;
  };

  const box = new THREE.Box3();
  const boxOf = (object) => box.setFromObject(object, false);

  let current = null;
  return {
    /** Opens `id`'s section (null closes all). switching: another part was open, so its
     *  slide-out waits SWITCH_OFFSET_MS longer (poses.js) and so do the pieces. */
    set(id, { switching = false } = {}) {
      const next = sections.has(id) ? id : null;
      if (next === current) return;
      const reduced = prefersReducedMotion();
      for (const s of sections.values()) {
        const open = s.id === next;
        const wasClosing = s.target === 0;
        s.target = open ? s.length : 0;
        if (open && wasClosing) s.wait = reduced ? 0 : (DELAY_MS[s.id] ?? REVEAL.DELAY_MS) + (switching ? SWITCH_OFFSET_MS : 0);
        if (reduced) { s.time = s.bones ? s.target : 0; apply(s); }
      }
      current = next;
      if (next && !failed) load();
      if (!reduced) stage.addUpdater(step);
      stage.invalidate();
    },
    /** Starts downloading the skeleton early, e.g. once the visitor is in. */
    preload: () => { if (sections.size && !failed) load(); },
    /** Fully open: the moment the bone labels may show. */
    isOpen: (id) => { const s = sections.get(id); return !!s?.bones && s.time >= s.length && s.target === s.length; },
    /** Any piece of this section away from its closed position. */
    isRevealed: (id) => (sections.get(id)?.time ?? 0) > 0,
    /** The section's bones in world space (for keeping labels off them). */
    bonesBox(id) {
      const bones = sections.get(id)?.bones;
      return bones ? boxOf(bones) : null;
    },
    /** The label marker of a bone, for its callout. */
    labelAnchor: (id, anchor) => sections.get(id)?.labels.get(anchor) ?? null,
    sections,
  };
}
