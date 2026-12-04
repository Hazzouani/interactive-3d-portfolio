import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { applyMaterials } from '../src/model/materials.js';

const tokens = { facet: '#2a2f38', skin: '#b98a6e', shirt: '#3b414c', pants: '#1c2027', serialText: '#c3c8d0' };

function meshNamed(materialName) {
  return new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ name: materialName }));
}

describe('applyMaterials', () => {
  it('gives the serial plate letters their own light color, solid', () => {
    const root = new THREE.Group();
    const letters = meshNamed('serial_text');
    const plate = meshNamed('hicham_base');
    root.add(letters, plate);
    applyMaterials({ root, shell: [] }, { tokens, quality: { shadows: false } });
    expect(letters.material.color.getHexString()).toBe('c3c8d0');
    expect(letters.material.transparent).toBe(false);
    expect(plate.material.color.getHexString()).toBe('2a2f38');
  });

  it('gives the inner walls of the opening halves the dark facet and marks them (F-05)', () => {
    const root = new THREE.Group();
    const wall = meshNamed('shell_inner');
    const sleeve = meshNamed('hicham_shirt');
    root.add(wall, sleeve);
    applyMaterials({ root, shell: [] }, { tokens, quality: { shadows: false } });
    expect(wall.material.color.getHexString()).toBe('2a2f38');
    expect(wall.userData.innerWall).toBe(true);
    expect(sleeve.userData.innerWall).toBeUndefined();
  });
});
