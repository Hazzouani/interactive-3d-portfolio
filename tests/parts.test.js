import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { blenderToThree, registerParts, partOf, PART_IDS } from '../src/model/parts.js';

function fakeModel({ skip = [], extras = {} } = {}) {
  const root = new THREE.Group();
  root.name = 'TEMPORARY_mannequin';
  root.userData.temporary = true;
  for (const id of PART_IDS) {
    if (skip.includes(id)) continue;
    const o = new THREE.Mesh(new THREE.BoxGeometry());
    o.name = id;
    o.position.set(1, 2, 3);
    Object.assign(o.userData, extras[id] ?? {});
    root.add(o);
  }
  const shell = new THREE.Group(); shell.name = 'headShell'; root.add(shell);
  for (const id of ['headShell_L', 'headShell_R', 'headShell_back']) {
    const m = new THREE.Mesh(new THREE.BoxGeometry()); m.name = id; shell.add(m);
  }
  return root;
}

describe('model parts', () => {
  it('converts Blender axes to three.js axes: (x, y, z) -> (x, z, -y)', () => {
    expect(blenderToThree([1, 2, 3])).toEqual([1, 3, -2]);
    expect(blenderToThree([0, -1, 0])).toEqual([0, 0, 1]); // torso: Blender -Y (toward the viewer) = three +Z
  });

  it('finds all six parts, the shell and the temporary flag', () => {
    const reg = registerParts(fakeModel());
    expect([...reg.parts.keys()]).toEqual(PART_IDS);
    expect(reg.shell).toHaveLength(3);
    expect(reg.missing).toEqual([]);
    expect(reg.temporary).toBe(true);
    expect(reg.parts.get('leftArm').rest.position.toArray()).toEqual([1, 2, 3]);
  });

  it('reads explode data from the model and normalizes it', () => {
    const reg = registerParts(fakeModel({ extras: { leftArm: { explode_dir: [2, 0, 0], explode_dist: 0.3 } } }));
    const arm = reg.parts.get('leftArm');
    expect(arm.explodeDir.toArray()).toEqual([1, 0, -0]);
    expect(arm.explodeDist).toBe(0.3);
  });

  it('falls back to default explode data when the model has none', () => {
    const arm = registerParts(fakeModel()).parts.get('rightArm');
    expect(arm.explodeDist).toBe(0.18);
    expect(arm.explodeDir.x).toBeLessThan(0);
  });

  it('reports missing parts instead of crashing', () => {
    const reg = registerParts(fakeModel({ skip: ['torso'] }));
    expect(reg.missing).toEqual(['torso']);
    expect(reg.parts.has('torso')).toBe(false);
  });

  it('maps a clicked mesh to its part; the head shell counts as the brain', () => {
    const root = fakeModel();
    expect(partOf(root.getObjectByName('leftLeg'))).toBe('leftLeg');
    expect(partOf(root.getObjectByName('headShell_R'))).toBe('brain');
    expect(partOf(root)).toBe(null);
  });
});
