import { describe, expect, it } from 'vitest';
import { reduce, INITIAL, createStore } from '../src/app/state.js';
import { stateToHash, hashToState } from '../src/app/router.js';

const run = (...actions) => actions.reduce(reduce, INITIAL);

describe('interaction state', () => {
  it('selects a part, and selecting it again goes back to the overview', () => {
    expect(run({ type: 'select', part: 'leftArm' })).toMatchObject({ mode: 'selected', selected: 'leftArm' });
    expect(run({ type: 'select', part: 'leftArm' }, { type: 'select', part: 'leftArm' })).toMatchObject({ mode: 'overview', selected: null });
  });
  it('switches directly to another part', () => {
    expect(run({ type: 'select', part: 'leftArm' }, { type: 'select', part: 'torso' })).toMatchObject({ mode: 'selected', selected: 'torso' });
  });
  it('keyboard selection (force) never deselects', () => {
    expect(run({ type: 'select', part: 'brain' }, { type: 'select', part: 'brain', force: true }).selected).toBe('brain');
  });
  it('Esc goes up one level: project -> part -> overview', () => {
    let s = run({ type: 'openProject', project: 'tidehaven' });
    expect(s).toMatchObject({ selected: 'rightArm', project: 'tidehaven' });
    s = reduce(s, { type: 'back' });
    expect(s).toMatchObject({ mode: 'selected', selected: 'rightArm', project: null });
    s = reduce(s, { type: 'back' });
    expect(s.mode).toBe('overview');
    expect(reduce(s, { type: 'back' })).toBe(s); // nothing above the overview
  });
  it('toggles the full explode view; a click in it selects a part', () => {
    const ex = run({ type: 'toggleExplode' });
    expect(ex.mode).toBe('exploded');
    expect(reduce(ex, { type: 'toggleExplode' }).mode).toBe('overview');
    expect(reduce(ex, { type: 'select', part: 'leftLeg' })).toMatchObject({ mode: 'selected', selected: 'leftLeg' });
    expect(reduce(ex, { type: 'back' }).mode).toBe('overview');
  });
  it('steps through the parts 01 -> 06 -> 01', () => {
    expect(run({ type: 'select', part: 'rightLeg' }, { type: 'step', delta: 1 }).selected).toBe('brain');
    expect(run({ type: 'select', part: 'brain' }, { type: 'step', delta: -1 }).selected).toBe('rightLeg');
    expect(run({ type: 'step', delta: 1 })).toBe(INITIAL); // nothing selected: no-op
  });
  it('ignores unknown parts and unchanged hovers', () => {
    expect(run({ type: 'select', part: 'tail' })).toBe(INITIAL);
    const h = run({ type: 'hover', part: 'torso' });
    expect(reduce(h, { type: 'hover', part: 'torso' })).toBe(h);
  });
  it('notifies listeners only on real changes', () => {
    const store = createStore();
    const seen = [];
    store.subscribe((s) => seen.push(s.mode));
    store.dispatch({ type: 'back' });
    store.dispatch({ type: 'select', part: 'torso' });
    expect(seen).toEqual(['selected']);
  });
});

describe('deep links', () => {
  it('turns states into hashes and back', () => {
    const cases = [
      [{ mode: 'selected', selected: 'leftArm', project: null }, '#left-arm'],
      [{ mode: 'selected', selected: 'rightArm', project: 'tidehaven' }, '#right-arm/tidehaven'],
      [{ mode: 'exploded', selected: null, project: null }, '#explode'],
      [{ mode: 'overview', selected: null, project: null }, ''],
    ];
    for (const [state, hash] of cases) {
      expect(stateToHash(state)).toBe(hash);
      expect(hashToState(hash)).toMatchObject({ mode: state.mode });
    }
    expect(hashToState('#right-arm/tidehaven')).toMatchObject({ selected: 'rightArm', project: 'tidehaven' });
  });
  it('ignores unknown or hidden targets', () => {
    expect(hashToState('#nope')).toEqual({ mode: 'overview' });
    expect(hashToState('#right-arm/not-a-project').project).toBe(null);
    expect(hashToState('#left-arm/tidehaven').project).toBe(null);
  });
});
