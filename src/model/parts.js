import * as THREE from 'three';

/** The six interactive parts, in the order of their numbers 01–06. */
export const PART_IDS = Object.freeze(['brain', 'torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg']);
export const SHELL_IDS = Object.freeze(['headShell_L', 'headShell_R', 'headShell_back']);

/** Fallback explode data (Blender axes), used when a part has no custom properties.
 *  Same values as Assets/3D Model.md §2. */
export const DEFAULT_EXPLODE = Object.freeze({
  torso: { dir: [0, -1, 0], dist: 0.04 },
  leftArm: { dir: [1, 0, 0.25], dist: 0.18 },
  rightArm: { dir: [-1, 0, 0.25], dist: 0.18 },
  leftLeg: { dir: [0.45, 0, -1], dist: 0.14 },
  rightLeg: { dir: [-0.45, 0, -1], dist: 0.14 },
});

/** Custom properties keep Blender's axes after export: three (x, y, z) = Blender (x, z, -y). */
export const blenderToThree = ([x, y, z]) => [x, z, -y];

/** Finds every part in a loaded model by name and records its rest pose and
 *  explode data. Missing parts are reported instead of throwing, so the site
 *  still works (the section stays reachable through the nav, see Interaction System). */
export function registerParts(root) {
  const parts = new Map();
  const missing = [];
  for (const id of PART_IDS) {
    const object = root.getObjectByName(id);
    if (!object) { missing.push(id); continue; }
    const data = object.userData ?? {};
    const fallback = DEFAULT_EXPLODE[id];
    const dir = Array.isArray(data.explode_dir) && data.explode_dir.length === 3 ? data.explode_dir : fallback?.dir;
    const dist = typeof data.explode_dist === 'number' ? data.explode_dist : fallback?.dist ?? 0;
    parts.set(id, {
      id,
      object,
      rest: { position: object.position.clone(), quaternion: object.quaternion.clone(), scale: object.scale.clone() },
      explodeDir: dir ? new THREE.Vector3(...blenderToThree(dir)).normalize() : new THREE.Vector3(),
      explodeDist: dist,
    });
  }
  const shell = SHELL_IDS.map((id) => root.getObjectByName(id)).filter(Boolean);
  for (const id of SHELL_IDS) if (!root.getObjectByName(id)) missing.push(id);

  let temporary = false;
  root.traverse((o) => { if (o.userData?.temporary) temporary = true; });

  return { root, parts, shell, serialPlate: root.getObjectByName('serialPlate') ?? null, missing, temporary };
}

/** Which part does a mesh belong to? Walks up the hierarchy; the head shell counts as the brain. */
export function partOf(object) {
  for (let o = object; o; o = o.parent) {
    if (PART_IDS.includes(o.name)) return o.name;
    if (o.name === 'headShell' || SHELL_IDS.includes(o.name)) return 'brain';
  }
  return null;
}
