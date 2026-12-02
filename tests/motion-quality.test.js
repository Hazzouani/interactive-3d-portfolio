import { describe, expect, it } from 'vitest';
import { cubicBezier, EASE } from '../src/animation/easing.js';
import { pickQuality } from '../src/scene/quality.js';

describe('easing', () => {
  it('starts at 0, ends at 1 and never goes backwards', () => {
    for (const ease of [EASE.out, EASE.inOut]) {
      expect(ease(0)).toBe(0);
      expect(ease(1)).toBe(1);
      let prev = 0;
      for (let x = 0.01; x <= 1; x += 0.01) { const y = ease(x); expect(y).toBeGreaterThanOrEqual(prev - 1e-9); prev = y; }
    }
  });
  it('matches the CSS curves at known points', () => {
    expect(EASE.inOut(0.5)).toBeCloseTo(0.5, 5); // symmetric curve
    expect(cubicBezier(0, 0, 1, 1)(0.3)).toBeCloseTo(0.3, 5); // linear
    expect(EASE.out(0.25)).toBeGreaterThan(0.6); // ease-out front-loads the motion
  });
});

describe('quality levels', () => {
  it('honours the URL override', () => {
    expect(pickQuality({ override: 'low' }).level.name).toBe('low');
    expect(pickQuality({ override: 'high', gpu: 'SwiftShader' }).level.name).toBe('high');
  });
  it('picks low for software or weak GPUs, little memory or few cores', () => {
    expect(pickQuality({ gpu: 'Google SwiftShader' }).level.name).toBe('low');
    expect(pickQuality({ gpu: 'Mali-T860' }).level.name).toBe('low');
    expect(pickQuality({ memory: 2 }).level.name).toBe('low');
    expect(pickQuality({ cores: 2 }).level.name).toBe('low');
  });
  it('picks high for a capable device', () => {
    expect(pickQuality({ gpu: 'Apple M3', memory: 8, cores: 8 }).level.name).toBe('high');
    expect(pickQuality({}).level.name).toBe('high');
  });
});
