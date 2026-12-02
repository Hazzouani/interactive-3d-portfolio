import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { computeView, PART_VIEWS } from '../src/interaction/focus.js';
import { panelOffsetPx, DEFAULT_VIEW } from '../src/scene/camera.js';
import { EASE } from '../src/animation/easing.js';

describe('camera focus', () => {
  const centers = { leftArm: () => new THREE.Vector3(0.4, 1.2, 0), brain: () => new THREE.Vector3(0, 1.72, 0) };

  it('makes room for the panel: right-side panel on desktop and tablet, none on phones', () => {
    expect(panelOffsetPx(1440)).toBe((440 + 32) / 2);
    expect(panelOffsetPx(1100)).toBe((380 + 32) / 2); // 1024–1279 px: the panel is 380 px (Design System §9)
    expect(panelOffsetPx(800)).toBe(200);
    expect(panelOffsetPx(375)).toBe(0);
  });

  it('frames the overview and pulls back 15% for the explode view', () => {
    const o = computeView({ mode: 'overview' }, centers, 1440);
    expect(o.position.toArray()).toEqual(DEFAULT_VIEW.position.toArray());
    const e = computeView({ mode: 'exploded' }, centers, 1440);
    const d0 = DEFAULT_VIEW.position.distanceTo(DEFAULT_VIEW.target);
    expect(e.position.distanceTo(e.target)).toBeCloseTo(d0 * 1.15, 5);
    expect(e.offsetPx).toBe(0);
  });

  it('looks at a selected part from its own side, at its distance', () => {
    const v = computeView({ mode: 'selected', selected: 'leftArm' }, centers, 1440);
    expect(v.target.toArray()).toEqual([0.4, 1.2, 0]);
    expect(v.position.distanceTo(v.target)).toBeCloseTo(PART_VIEWS.leftArm.distance, 5);
    expect(v.position.x).toBeGreaterThan(v.target.x); // left arm: camera on its (+x) side
    expect(v.offsetPx).toBeGreaterThan(0);
  });
});

describe('lock easing', () => {
  it('overshoots by at most 2% and settles exactly', () => {
    let max = 0;
    for (let t = 0; t <= 1; t += 0.001) max = Math.max(max, EASE.lock(t));
    expect(max).toBeGreaterThan(1);
    expect(max).toBeLessThanOrEqual(1.02);
    expect(EASE.lock(1)).toBe(1);
  });
});
