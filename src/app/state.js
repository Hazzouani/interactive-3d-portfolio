/** The single interaction state (Architecture §2, User Flow §2).
 *  Pure logic, no DOM or three.js, so every transition is unit-tested.
 *
 *  mode: 'overview' | 'selected' | 'exploded'
 *  selected: part id or null · hovered: part id or null · project: project id or null */
import { PART_IDS } from '../model/parts.js';

export const INITIAL = Object.freeze({ mode: 'overview', selected: null, hovered: null, project: null });

export function reduce(state, action) {
  switch (action.type) {
    case 'hover':
      if (state.hovered === action.part) return state;
      return { ...state, hovered: PART_IDS.includes(action.part) ? action.part : null };
    case 'select': {
      if (!PART_IDS.includes(action.part)) return state;
      // Clicking the selected part again deselects it (DEC-010).
      if (state.mode === 'selected' && state.selected === action.part && !action.force) return { ...INITIAL, hovered: state.hovered };
      return { ...state, mode: 'selected', selected: action.part, project: null };
    }
    case 'openProject':
      return { ...state, mode: 'selected', selected: 'rightArm', project: action.project };
    case 'closeProject':
      return state.project ? { ...state, project: null } : state;
    case 'back': // Esc: always one level up
      if (state.project) return { ...state, project: null };
      if (state.mode !== 'overview') return { ...INITIAL, hovered: state.hovered };
      return state;
    case 'toggleExplode':
      return state.mode === 'exploded' ? { ...INITIAL } : { ...INITIAL, mode: 'exploded' };
    case 'step': { // previous / next part, 01 -> 06 -> 01
      const i = PART_IDS.indexOf(state.selected);
      if (i < 0) return state;
      const next = PART_IDS[(i + action.delta + PART_IDS.length) % PART_IDS.length];
      return { ...state, mode: 'selected', selected: next, project: null };
    }
    case 'reset':
      return { ...INITIAL };
    case 'set': // from the router
      return { ...INITIAL, ...action.state, hovered: state.hovered };
    default:
      return state;
  }
}

export function createStore(initial = INITIAL) {
  let state = initial;
  const listeners = new Set();
  return {
    get: () => state,
    dispatch(action) {
      const prev = state;
      state = reduce(state, action);
      if (state !== prev) for (const fn of listeners) fn(state, prev, action);
      return state;
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
