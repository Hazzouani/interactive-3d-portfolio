import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { INTRO_DELAY_MS, INTRO_ORDER, INTRO_PART_MS, INTRO_STUDIO, introDuration, introEnd, introStart } from '../src/scene/intro.js';
import { IDLE_AMPLITUDE, IDLE_PERIOD_MS, idleOffset } from '../src/scene/idle.js';
import { CURSOR_LIGHT_RANGE, cursorLightOffset } from '../src/scene/cursorLight.js';
import { REPEAT_GAP_MS, shouldPlay } from '../src/audio/sound.js';
import { SWITCH_OFFSET_MS } from '../src/interaction/poses.js';
import { FAST_FORWARD_MS, LOADING_MIN_MS, pacedProgress, shownProgress } from '../src/ui/loading.js';

describe('intro (DEC-039)', () => {
  it('locks the body on under the head: torso first, then arms, then legs', () => {
    expect(INTRO_ORDER.map(([id]) => id)).toEqual(['torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg']);
    const times = INTRO_ORDER.map(([, at]) => at);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it('stays within 2.5 s from Enter to a white studio (Design System §8)', () => {
    expect(introDuration()).toBeLessThanOrEqual(2500);
    expect(introDuration()).toBe(INTRO_DELAY_MS + introEnd());
    expect(introEnd()).toBeGreaterThanOrEqual(Math.max(...INTRO_ORDER.map(([, at]) => at)) + INTRO_PART_MS);
    expect(introEnd()).toBeGreaterThanOrEqual(INTRO_STUDIO.at + INTRO_STUDIO.duration);
  });

  it('starts the torso below its socket and the limbs well out along their direction', () => {
    const rest = new THREE.Vector3(0, 1.3, 0);
    const torso = introStart(rest, new THREE.Vector3(0, 0, 1), 0.04, 'torso');
    expect(torso.x).toBe(0);
    expect(torso.y).toBeCloseTo(1.3 - 0.32);
    const armRest = new THREE.Vector3(0.23, 1.45, 0);
    const dir = new THREE.Vector3(0.97, 0.24, 0).normalize();
    const arm = introStart(armRest, dir, 0.18, 'leftArm');
    expect(arm.distanceTo(armRest)).toBeCloseTo(0.396);
    expect(arm.x).toBeGreaterThan(armRest.x);
  });
});

describe('idle motion (REQ-034)', () => {
  it('rises and settles within the amplitude, once per period', () => {
    expect(idleOffset(0)).toBe(0);
    for (let t = 0; t < 20000; t += 137) expect(Math.abs(idleOffset(t))).toBeLessThanOrEqual(IDLE_AMPLITUDE + 1e-12);
    expect(idleOffset(IDLE_PERIOD_MS / 4)).toBeCloseTo(IDLE_AMPLITUDE);
    expect(idleOffset(1234 + IDLE_PERIOD_MS)).toBeCloseTo(idleOffset(1234));
  });
});

describe('light follows the cursor (REQ-067)', () => {
  it('shifts the key light with the pointer, never more than its range', () => {
    expect(cursorLightOffset(0, 0)).toEqual({ x: 0, y: -0 });
    expect(cursorLightOffset(1, -1)).toEqual({ x: CURSOR_LIGHT_RANGE.x, y: CURSOR_LIGHT_RANGE.y });
    expect(cursorLightOffset(5, 5)).toEqual({ x: CURSOR_LIGHT_RANGE.x, y: -CURSOR_LIGHT_RANGE.y });
  });
});

describe('sound (REQ-068)', () => {
  it('plays the same sound once when it repeats within the gap', () => {
    expect(shouldPlay(1000, undefined)).toBe(true);
    expect(shouldPlay(1000 + REPEAT_GAP_MS - 1, 1000)).toBe(false);
    expect(shouldPlay(1000 + REPEAT_GAP_MS, 1000)).toBe(true);
  });
});

describe('switching parts (Design System §7)', () => {
  it('starts the new part 200 ms after the previous one starts returning', () => {
    expect(SWITCH_OFFSET_MS).toBe(200);
  });
});

describe('paced loading (DEC-042)', () => {
  it('takes 5 s, as Hicham asked', () => {
    expect(LOADING_MIN_MS).toBe(5000);
  });

  it('runs from 0 to 1, never backwards, with a stall like a real download', () => {
    expect(pacedProgress(0)).toBe(0);
    expect(pacedProgress(-1)).toBe(0);
    expect(pacedProgress(1)).toBe(1);
    expect(pacedProgress(2)).toBe(1);
    let last = 0;
    for (let u = 0; u <= 1; u += 0.01) { const p = pacedProgress(u); expect(p).toBeGreaterThanOrEqual(last); last = p; }
    // The stall: 12% of the time adds only 3% of progress.
    expect(pacedProgress(0.42) - pacedProgress(0.3)).toBeLessThan(0.04);
  });
});

describe('what the loading outline shows (DEC-042)', () => {
  const base = { startedAt: 0, minDuration: 8000 };
  it('follows the pace while the real download is ahead', () => {
    expect(shownProgress({ ...base, now: 4000, real: 1 })).toBeCloseTo(pacedProgress(0.5));
    expect(shownProgress({ ...base, now: 8000, real: 1 })).toBe(1);
  });
  it('never runs ahead of the real download', () => {
    expect(shownProgress({ ...base, now: 7900, real: 0.3 })).toBe(0.3);
    expect(shownProgress({ ...base, now: 20000, real: 0.99 })).toBe(0.99);
  });
  it('finishes within the fast-forward time after a click, once the figure has loaded', () => {
    const fastForward = { at: 2000, from: pacedProgress(0.25) };
    expect(shownProgress({ ...base, now: 2000 + FAST_FORWARD_MS / 2, real: 1, fastForward })).toBeGreaterThan(pacedProgress(0.3));
    expect(shownProgress({ ...base, now: 2000 + FAST_FORWARD_MS, real: 1, fastForward })).toBe(1);
  });
  it('shows only the real download when the minimum is switched off', () => {
    expect(shownProgress({ startedAt: 0, minDuration: 0, now: 10, real: 0.42 })).toBe(0.42);
  });
});

describe('sound default (DEC-048)', () => {
  it('is on unless the visitor turns it off', async () => {
    const { createSound } = await import('../src/audio/sound.js');
    expect(createSound().enabled).toBe(true);
    expect(createSound({ enabled: false }).enabled).toBe(false);
  });
});

describe('idle turntable (DEC-053)', async () => {
  const { spinStep, SPIN_PERIOD_MS } = await import('../src/scene/idle.js');
  const run = (state, mode, ms, dt = 16) => { for (let t = 0; t < ms; t += dt) state = spinStep(state, dt, mode); return state; };

  it('eases into one slow turn per period', () => {
    const s = run({ angle: 0, velocity: 0 }, 'spin', 4000);
    expect(s.velocity).toBeCloseTo((2 * Math.PI) / SPIN_PERIOD_MS, 6);
    expect(s.angle).toBeGreaterThan(0);
    expect(s.angle).toBeLessThan(Math.PI); // a few seconds is only a small part of a turn
  });

  it('keeps the angle between -π and π while turning', () => {
    const s = run({ angle: 0, velocity: 0 }, 'spin', SPIN_PERIOD_MS * 1.3);
    expect(s.angle).toBeGreaterThan(-Math.PI);
    expect(s.angle).toBeLessThanOrEqual(Math.PI);
  });

  it('holds still on input or hover', () => {
    expect(spinStep({ angle: 1.2, velocity: 0.0001 }, 16, 'hold')).toEqual({ angle: 1.2, velocity: 0 });
  });

  it('turns back to the front the short way, within about half a second', () => {
    const fromLeft = run({ angle: 2.5, velocity: 0 }, 'front', 100);
    expect(fromLeft.angle).toBeLessThan(2.5); // 2.5 rad: back through 0, not on to 2π
    expect(run({ angle: 2.5, velocity: 0 }, 'front', 700).angle).toBe(0);
    expect(run({ angle: -3.0, velocity: 0 }, 'front', 100).angle).toBeGreaterThan(-3.0);
  });
});

describe('sound waits for the first gesture (BUG-013)', async () => {
  const { createSound } = await import('../src/audio/sound.js');
  const fakeDoc = () => { const fns = {}; return { fns, addEventListener: (t, fn) => { fns[t] = fn; }, removeEventListener: (t) => { delete fns[t]; } }; };

  it('is on by default but locked until a click, tap or key press', () => {
    const doc = fakeDoc();
    const sound = createSound({ doc });
    expect(sound.enabled).toBe(true);
    expect(sound.unlocked).toBe(false);
    expect(Object.keys(doc.fns).sort()).toEqual(['keydown', 'pointerdown', 'touchend']);
    doc.fns.pointerdown();
    expect(sound.unlocked).toBe(true);
    expect(Object.keys(doc.fns)).toEqual([]); // listens only once
  });

  it('is unlocked by Enter on the start screen (setEnabled runs in that click)', () => {
    const sound = createSound({ doc: fakeDoc() });
    sound.setEnabled(true);
    expect(sound.unlocked).toBe(true);
  });
});

describe('switching parts only whooshes (DEC-054)', async () => {
  const { poseSound } = await import('../src/audio/sound.js');
  it('keeps the slide, drops the lock while another part is open', () => {
    expect(poseSound('slide', { mode: 'selected' })).toBe('slide');
    expect(poseSound('lock', { mode: 'selected' })).toBe(null);
    expect(poseSound('lock', { mode: 'overview' })).toBe('lock');
    expect(poseSound('lock', { mode: 'exploded' })).toBe('lock');
  });
});

describe('drag to turn the figure (DEC-057)', async () => {
  const { coast, DRAG_SPEED } = await import('../src/scene/idle.js');
  it('turns about half a turn for a 400 px drag', () => {
    expect(400 * DRAG_SPEED).toBeGreaterThan(Math.PI * 0.9);
    expect(400 * DRAG_SPEED).toBeLessThan(Math.PI * 1.1);
  });
  it('keeps turning after a flick and slows down to a stop', () => {
    let s = { angle: 0, velocity: 0.004 };
    const first = coast(s, 16);
    expect(first.angle).toBeGreaterThan(0);
    expect(first.velocity).toBeLessThan(0.004);
    for (let t = 0; t < 5000; t += 16) s = coast(s, 16);
    expect(s.velocity).toBe(0);
    expect(s.angle).toBeGreaterThan(-Math.PI);
    expect(s.angle).toBeLessThanOrEqual(Math.PI);
  });
});
