import { describe, expect, it } from 'vitest';
import { VOLUME, PEAKS } from '../src/audio/sound.js';

describe('sound volume', () => {
  it('is louder than the first two versions (0.6, then 1.0), as Hicham asked', () => {
    expect(VOLUME).toBeGreaterThan(1.0);
  });

  it('never clips, even when the click and the knock peak together', () => {
    expect(VOLUME * (PEAKS.tick + PEAKS.knock)).toBeLessThan(1);
    expect(VOLUME * PEAKS.slide).toBeLessThan(1);
  });
});
