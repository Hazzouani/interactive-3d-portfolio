import { describe, expect, it } from 'vitest';
import { BRAIN_MESH } from '../src/ui/brainMesh.js';
import { projectBrain, projectedWidth, STILL_ANGLE } from '../src/ui/spinningBrain.js';

describe('spinning brain on the loading screen (DEC-052)', () => {
  const faces = BRAIN_MESH.faces.length / 3;
  const meanZ = BRAIN_MESH.vertices.filter((_, i) => i % 3 === 2).reduce((s, z) => s + z, 0) / (BRAIN_MESH.vertices.length / 3);

  it('is a light mesh', () => {
    expect(faces).toBeLessThan(300);
    expect(BRAIN_MESH.faces.every((i) => i >= 0 && i < BRAIN_MESH.vertices.length / 3)).toBe(true);
  });

  it('draws only the faces toward the viewer, far ones first', () => {
    const shown = projectBrain(0);
    expect(shown.length).toBeGreaterThan(faces * 0.3);
    expect(shown.length).toBeLessThan(faces * 0.7);
    const avgDepth = shown.reduce((s, f) => s + f.depth / 3, 0) / shown.length;
    expect(avgDepth).toBeGreaterThan(meanZ); // the front half, not the back
    for (let i = 1; i < shown.length; i++) expect(shown[i].depth).toBeGreaterThanOrEqual(shown[i - 1].depth);
    expect(shown.every((f) => f.shade >= 0 && f.shade <= 1)).toBe(true);
  });

  it('shows the narrow front and the long side as it turns', () => {
    expect(projectedWidth(Math.PI / 2)).toBeGreaterThan(projectedWidth(0) * 1.3);
    expect(projectedWidth(STILL_ANGLE)).toBeGreaterThan(projectedWidth(0));
    expect(projectedWidth(Math.PI / 2)).toBeLessThanOrEqual(21.2); // fits inside the head
  });
});
