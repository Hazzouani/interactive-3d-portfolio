/** Deep links (DEC-026): every state has a URL hash, e.g. #left-arm or
 *  #right-arm/tidehaven. Works on any static host (Vercel, DEC-064) because hashes need no server. */
import { getParts, getProject } from '../content/index.js';

export function stateToHash(state) {
  if (state.mode === 'exploded') return '#explode';
  if (state.mode !== 'selected') return '';
  const part = getParts().find((p) => p.id === state.selected);
  if (!part) return '';
  return `#${part.slug}${state.project ? `/${state.project}` : ''}`;
}

export function hashToState(hash) {
  const [slug, project] = hash.replace(/^#/, '').split('/');
  if (!slug) return { mode: 'overview' };
  if (slug === 'explode') return { mode: 'exploded' };
  const part = getParts().find((p) => p.slug === slug);
  if (!part) return { mode: 'overview' };
  const validProject = part.id === 'rightArm' && project && getProject(project) ? project : null;
  return { mode: 'selected', selected: part.id, project: validProject };
}

/** Keeps the address bar and the store in sync, both ways. */
export function connectRouter(store, win = window) {
  let applying = false;
  const fromHash = () => {
    applying = true;
    store.dispatch({ type: 'set', state: hashToState(win.location.hash) });
    applying = false;
    // A broken link (#nope, #right-arm/not-a-project) falls back to the nearest
    // state; show that state's address instead of the broken one (BUG-009).
    const hash = stateToHash(store.get());
    if (hash !== win.location.hash) win.history.replaceState(null, '', hash || win.location.pathname + win.location.search);
  };
  win.addEventListener('hashchange', fromHash);
  store.subscribe((state) => {
    if (applying) return;
    const hash = stateToHash(state);
    if (hash !== win.location.hash && !(hash === '' && win.location.hash === '')) {
      win.history.pushState(null, '', hash || win.location.pathname + win.location.search);
    }
  });
  win.addEventListener('popstate', fromHash);
  return { start: fromHash };
}
