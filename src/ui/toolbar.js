import { t, onLocaleChange } from '../content/index.js';
import { h } from './dom.js';

/** Overview controls, bottom-right (User Flow §4): Explode all (E) and Reset view.
 *  Sound joins them in Phase 8 (T08.10). */
export function createToolbar(store, doc = document) {
  const explode = h('button', {
    type: 'button', class: 'button toolbar__explode', 'aria-pressed': 'false', 'aria-keyshortcuts': 'E',
    onclick: () => store.dispatch({ type: 'toggleExplode' }),
  }, t('toolbar.explode'), h('kbd', { class: 'kbd', 'aria-hidden': 'true', text: 'E' }));
  const reset = h('button', {
    type: 'button', class: 'button',
    onclick: () => store.dispatch({ type: 'reset' }),
  }, t('toolbar.reset'));
  const root = h('div', { class: 'toolbar', role: 'group', 'aria-label': t('toolbar.label') }, explode, reset);
  doc.querySelector('.chrome').append(root);

  const kbd = explode.querySelector('.kbd');
  onLocaleChange(() => {
    explode.replaceChildren(t('toolbar.explode'), kbd);
    reset.textContent = t('toolbar.reset');
    root.setAttribute('aria-label', t('toolbar.label'));
  });

  const sync = (state) => explode.setAttribute('aria-pressed', String(state.mode === 'exploded'));
  store.subscribe(sync);
  sync(store.get());
  return root;
}
