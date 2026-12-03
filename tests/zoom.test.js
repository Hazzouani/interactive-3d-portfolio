import { describe, expect, it } from 'vitest';
import { ZOOM_IN, CLOSE_RETURN_MS, IDLE_RETURN_MS, zoomLimits, isClose, returnDelay } from '../src/scene/controls.js';

describe('zoom (REQ-070: the serial plate can be read up close)', () => {
  it('lets the overview zoom in much further, towards the cursor', () => {
    const z = zoomLimits(5, true);
    expect(z.min).toBeCloseTo(5 / ZOOM_IN.overview);
    expect(ZOOM_IN.overview).toBeGreaterThanOrEqual(5);
    expect(z.toCursor).toBe(true);
  });

  it('keeps a part view as it was: 1.3× towards the centre', () => {
    const z = zoomLimits(1.5, false);
    expect(z.min).toBeCloseTo(1.5 / 1.3);
    expect(z.max).toBeCloseTo(1.5 / 0.85);
    expect(z.toCursor).toBe(false);
  });

  it('counts as close only past the normal 1.3× zoom', () => {
    expect(isClose(5 / 1.3, 5)).toBe(false);
    expect(isClose(5 / 2, 5)).toBe(true);
    expect(isClose(5, 5)).toBe(false);
  });

  it('waits longer before flying back when the visitor is reading up close', () => {
    expect(returnDelay(5, 5)).toBe(IDLE_RETURN_MS);
    expect(returnDelay(1, 5)).toBe(CLOSE_RETURN_MS);
    expect(CLOSE_RETURN_MS).toBeGreaterThan(IDLE_RETURN_MS);
  });
});
