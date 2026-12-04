import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createOutline } from '../src/scene/outline.js';

// Enough of the stage for the outline: no WebGL needed.
const stage = { size: { width: 800, height: 600 }, tokens: { outline: '#1d4fe0' }, renderer: { getPixelRatio: () => 1 }, onResize() {}, invalidate() {} };

// Collects a part's meshes the way interaction/index.js does: every mesh under the part.
const meshesOf = (part) => { const out = []; part.traverse((o) => o.isMesh && out.push(o)); return out; };
const countMeshes = (part) => meshesOf(part).length;

describe('outline (BUG-007)', () => {
  it('keeps one hull per mesh, however often a part is hovered or selected', () => {
    const part = new THREE.Group();
    part.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    const outline = createOutline(stage);
    for (let i = 0; i < 5; i++) { outline.set(meshesOf(part)); outline.set([]); }
    expect(countMeshes(part)).toBe(2); // the part's own mesh and its one hull
  });

  it('shows the hull while outlined and hides it afterwards', () => {
    const part = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    part.add(mesh);
    const outline = createOutline(stage);
    outline.set(meshesOf(part));
    const hull = mesh.children.find((c) => c.userData.isOutline);
    expect(hull?.visible).toBe(true);
    outline.set([]);
    expect(hull.visible).toBe(false);
  });

  it('leaves the inner walls of an opening part out, so no line shows along a cut (F-05)', () => {
    const part = new THREE.Group();
    const skin = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const wall = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    wall.userData.innerWall = true;
    part.add(skin, wall);
    const outline = createOutline(stage);
    outline.set(meshesOf(part));
    expect(skin.children.some((c) => c.userData.isOutline)).toBe(true);
    expect(wall.children.some((c) => c.userData.isOutline)).toBe(false);
  });
});

describe('outline of a part made of opening pieces (F-05)', () => {
  // Two halves of one closed box, side by side: their seam must not get an outline of its own.
  const half = (x) => {
    const piece = new THREE.Group();
    piece.userData.panel_order = 0;
    const skin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 1).translate(x, 0, 0), new THREE.MeshBasicMaterial());
    piece.add(skin);
    return { piece, skin };
  };
  it('gives all pieces of a part one shared hull, so no line runs along a cut', () => {
    const part = new THREE.Group();
    part.userData.explode_dist = 0.18;
    const a = half(-0.25), b = half(0.25);
    part.add(a.piece, b.piece);
    part.updateMatrixWorld(true);
    const outline = createOutline(stage);
    outline.set([a.skin, b.skin]);
    const hulls = []; part.traverse((o) => o.userData.isOutline && hulls.push(o));
    expect(hulls.length).toBe(1);
    expect(hulls[0].parent).toBe(part);
    expect(hulls[0].visible).toBe(true);
    outline.set([]);
    expect(hulls[0].visible).toBe(false);
  });
});
