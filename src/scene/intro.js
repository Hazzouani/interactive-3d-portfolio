import * as THREE from 'three';
import { EASE } from '../animation/easing.js';

/** When each part starts locking on, in ms after the intro starts (DEC-039):
 *  the torso under the head first, then the arms, then the legs. */
export const INTRO_ORDER = Object.freeze([['torso', 0], ['leftArm', 160], ['rightArm', 260], ['leftLeg', 420], ['rightLeg', 520]]);
export const INTRO_PART_MS = 700;
/** The studio fades from black to white as the last part locks. */
export const INTRO_STUDIO = Object.freeze({ at: 1000, duration: 650 });
/** The intro starts this long after Enter, while the drawn head is still on its way. */
export const INTRO_DELAY_MS = 450;

/** When the intro itself is over: the last lock or the end of the studio fade. */
export function introEnd() {
  const lastLock = Math.max(...INTRO_ORDER.map(([, at]) => at)) + INTRO_PART_MS;
  return Math.max(lastLock, INTRO_STUDIO.at + INTRO_STUDIO.duration);
}

/** Total time from Enter to a white studio. Must stay ≤ 2.5 s (Design System §8). */
export const introDuration = () => INTRO_DELAY_MS + introEnd();

/** Where a part starts: well out along its explode direction. The torso's own
 *  direction is a small step forward, so it rises from below instead. */
export function introStart(rest, dir, dist, id) {
  if (id === 'torso' || dist < 0.08) return rest.clone().add(new THREE.Vector3(0, -0.32, 0));
  return rest.clone().addScaledVector(dir, Math.max(dist * 2.2, 0.3));
}

/** The 3D half of the entry (DEC-039). prepare() turns the studio dark and pulls
 *  the body apart (the head stays in place for the drawn head to land on);
 *  play() locks the parts on and brings the white studio back; skip() jumps
 *  straight to the end. */
export function createIntro(stage, registry) {
  const { scene, tokens } = stage;
  const ink = new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--color-ink').trim() || '#0b0d12');
  const studio = new THREE.Color(tokens.bg);
  const floor = scene.getObjectByName('floor');
  const shadow = scene.getObjectByName('shadowCatcher') ?? scene.getObjectByName('blobShadow');
  const fades = [floor, shadow].filter(Boolean).map((object) => ({ material: object.material, full: object.material.opacity, wasTransparent: object.material.transparent }));
  const parts = INTRO_ORDER.map(([id, at]) => {
    const part = registry.parts.get(id);
    if (!part) return null;
    const rest = part.rest.position.clone();
    return { id, at, object: part.object, rest, start: introStart(rest, part.explodeDir, part.explodeDist, id) };
  }).filter(Boolean);

  let running = null;

  const setStudio = (k) => {
    scene.background = ink.clone().lerp(studio, k);
    for (const f of fades) {
      f.material.transparent = k < 1 ? true : f.wasTransparent;
      f.material.opacity = f.full * k;
      f.material.needsUpdate = true;
    }
  };

  const finish = () => {
    for (const p of parts) p.object.position.copy(p.rest);
    setStudio(1);
    stage.invalidate();
  };

  return {
    prepare() {
      for (const p of parts) p.object.position.copy(p.start);
      setStudio(0);
      stage.invalidate();
    },

    /** Where the 3D head is on screen: { x, y, size } in CSS pixels, for the handoff. */
    headRect() {
      const head = registry.root.getObjectByName('headShell') ?? registry.parts.get('brain')?.object;
      if (!head) return null;
      head.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(head);
      const { width, height } = stage.size;
      const rect = stage.renderer.domElement.getBoundingClientRect();
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
        const v = new THREE.Vector3(x, y, z).project(stage.camera);
        const sx = (v.x * 0.5 + 0.5) * width, sy = (-v.y * 0.5 + 0.5) * height;
        minX = Math.min(minX, sx); maxX = Math.max(maxX, sx); minY = Math.min(minY, sy); maxY = Math.max(maxY, sy);
      }
      return { x: rect.left + (minX + maxX) / 2, y: rect.top + (minY + maxY) / 2, size: maxY - minY };
    },

    /** Locks the parts on, one by one, then fades the studio in. onLock(id) fires
     *  as each part clicks into place. Resolves when the studio is white. */
    play({ delay = 0, onLock } = {}) {
      running?.cancel();
      let elapsed = -delay;
      let cancelled = false;
      const locked = new Set();
      return new Promise((resolve) => {
        const step = (dt) => {
          if (cancelled) { resolve(); return false; }
          elapsed += dt;
          for (const p of parts) {
            const k = Math.min(1, Math.max(0, (elapsed - p.at) / INTRO_PART_MS));
            p.object.position.lerpVectors(p.start, p.rest, EASE.lock(k));
            if (k >= 1 && !locked.has(p.id)) { locked.add(p.id); onLock?.(p.id); }
          }
          setStudio(EASE.inOut(Math.min(1, Math.max(0, (elapsed - INTRO_STUDIO.at) / INTRO_STUDIO.duration))));
          if (elapsed >= introEnd()) { finish(); resolve(); return false; }
          return true;
        };
        running = { cancel: () => { cancelled = true; } };
        stage.addUpdater(step);
      });
    },

    skip() {
      running?.cancel();
      running = null;
      finish();
    },
  };
}
