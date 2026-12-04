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

  it('on phones, frames the selected part in the space above the peek bar (DEC-045)', () => {
    const free = computeView({ mode: 'selected', selected: 'leftArm' }, centers, 390, 844);
    expect(free.offsetPy).toBe(0); // nothing covers the screen yet
    const peek = computeView({ mode: 'selected', selected: 'leftArm' }, centers, 390, 844, { cover: 240 });
    // The free space runs from the header (104 px) to the bar's top (844 - 240); its middle is 354 px, 68 px above the screen's.
    expect(peek.offsetPy).toBe(68);
    // Never closer than without a cover; and with today's card (60% of the screen,
    // DEC-046) there's too little space, so the camera moves back to keep the part whole.
    // (Since F-05 the distance comes from the part's size: a 240 px bar leaves enough room.)
    expect(peek.position.distanceTo(peek.target)).toBeGreaterThanOrEqual(free.position.distanceTo(free.target));
    const card = computeView({ mode: 'selected', selected: 'leftArm' }, centers, 390, 844, { cover: 0.6 * 844 });
    expect(card.position.distanceTo(card.target)).toBeGreaterThan(free.position.distanceTo(free.target));
    // Desktop ignores the cover: its panel sits beside the figure.
    expect(computeView({ mode: 'selected', selected: 'leftArm' }, centers, 1440, 900, { cover: 240 }).offsetPy).toBe(0);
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

describe('responsive framing (Phase 9, DEC-043)', () => {
  it('keeps the approved desktop framing on large landscape screens', async () => {
    const { overviewView, DEFAULT_VIEW } = await import('../src/scene/camera.js');
    for (const [w, h] of [[1440, 900], [1920, 1080], [1280, 800], [1024, 768]]) {
      const view = overviewView(w, h);
      expect(view.position.toArray()).toEqual(DEFAULT_VIEW.position.toArray());
      expect(view.offsetPy).toBe(0);
    }
  });

  it('moves closer on portrait screens and centres the figure between header and controls', async () => {
    const { overviewView, DEFAULT_VIEW, FIGURE, fovFor, overviewBand } = await import('../src/scene/camera.js');
    const THREE = await import('three');
    for (const [w, h] of [[360, 640], [390, 844], [768, 1024]]) {
      const view = overviewView(w, h);
      const distance = view.position.distanceTo(view.target);
      expect(distance).toBeLessThan(DEFAULT_VIEW.position.distanceTo(DEFAULT_VIEW.target));
      // The figure fills up to 90% of the band: less where the arms' width sets the limit.
      const band = overviewBand(w);
      const px = (FIGURE.height / (2 * distance * Math.tan(THREE.MathUtils.degToRad(fovFor(w / h)) / 2))) * h;
      expect(px / (h - band.top - band.bottom)).toBeLessThanOrEqual(0.9 + 1e-9);
      expect(px / (h - band.top - band.bottom)).toBeGreaterThan(0.6);
      expect(view.offsetPy).toBe(Math.round(h / 2 - (band.top + h - band.bottom) / 2));
    }
  });

  it('moves back on short landscape screens so the figure fits', async () => {
    const { overviewView, DEFAULT_VIEW } = await import('../src/scene/camera.js');
    const view = overviewView(844, 390);
    expect(view.position.distanceTo(view.target)).toBeGreaterThan(DEFAULT_VIEW.position.distanceTo(DEFAULT_VIEW.target));
  });
});

describe('responsive framing keeps the arms on screen', () => {
  it('fits the A-pose width on tall, narrow phones', async () => {
    const { overviewView, FIGURE, fovFor } = await import('../src/scene/camera.js');
    const THREE = await import('three');
    for (const [w, h] of [[390, 844], [360, 800], [375, 812]]) {
      const view = overviewView(w, h);
      const d = view.position.distanceTo(view.target);
      const visibleWidth = 2 * d * Math.tan(THREE.MathUtils.degToRad(fovFor(w / h)) / 2) * (w / h);
      expect(FIGURE.width / visibleWidth).toBeLessThanOrEqual(0.9 + 1e-9);
    }
  });
});

describe('phone framing of an opened part (F-05)', () => {
  it('fills the free band above the card with the opened part, closer than the old ×3 rule', async () => {
    const { PART_SIZE } = await import('../src/interaction/focus.js');
    const { fovFor, overviewBand } = await import('../src/scene/camera.js');
    const centers = { leftArm: () => new THREE.Vector3(0.4, 1.2, 0) };
    const [w, h, cover] = [375, 812, 0.6 * 812];
    const v = computeView({ mode: 'selected', selected: 'leftArm' }, centers, w, h, { cover });
    const d = v.position.distanceTo(v.target);
    const free = h - overviewBand(w).top - cover;
    const shownPx = (PART_SIZE.leftArm[0] / (2 * d * Math.tan(THREE.MathUtils.degToRad(fovFor(w / h)) / 2))) * h;
    expect(shownPx / free).toBeCloseTo(0.85, 1);
    expect(d).toBeLessThan(PART_VIEWS.leftArm.distance * 3);
  });
});
