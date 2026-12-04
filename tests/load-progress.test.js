import { describe, expect, it } from 'vitest';
import { progressOf, MODEL_SIZES } from '../src/model/loader.js';

describe('loading progress without Content-Length (T12.5, REQ-054)', () => {
  it('uses the size from the server when it sends one', () => {
    expect(progressOf({ lengthComputable: true, loaded: 50, total: 200 }, 999)).toBe(0.25);
  });

  it('falls back to the size known at build time (Vercel sends Brotli without a size)', () => {
    expect(progressOf({ lengthComputable: false, loaded: 100, total: 0 }, 400)).toBe(0.25);
  });

  it('never goes past 1 and reports nothing when no size is known', () => {
    expect(progressOf({ lengthComputable: false, loaded: 500, total: 0 }, 400)).toBe(1);
    expect(progressOf({ lengthComputable: false, loaded: 100, total: 0 }, undefined)).toBeUndefined();
  });

  it('knows the size of every model at build time', () => {
    for (const file of ['body.glb', 'brain-detail.glb', 'project-objects.glb']) expect(MODEL_SIZES[file]).toBeGreaterThan(100_000);
  });
});
