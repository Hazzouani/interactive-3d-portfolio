import { t, onLocaleChange } from '../content/index.js';
import { h } from './dom.js';

/** Two quiet hints (User Flow §1 and §2):
 *  - "Click a part to explore" after 4 s without input in the overview. It goes
 *    away at the first interaction and doesn't come back this visit.
 *  - "Click a part to open it · E or Esc to reassemble" while exploded.
 *  Screen readers get the same information from the stage label and the
 *  announcements, so both are hidden from them. */
export function createHints(store, { doc = document, delay = 4000 } = {}) {
  const touch = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
  const start = h('p', { class: 'hint hint--start', 'aria-hidden': 'true', text: t(touch ? 'hints.startTouch' : 'hints.start') });
  const explode = h('p', { class: 'hint hint--explode', 'aria-hidden': 'true', text: t(touch ? 'hints.explodeTouch' : 'hints.explode') });
  doc.querySelector('.chrome').append(start, explode);
  onLocaleChange(() => {
    start.textContent = t(touch ? 'hints.startTouch' : 'hints.start');
    explode.textContent = t(touch ? 'hints.explodeTouch' : 'hints.explode');
  });

  let done = false;
  const events = ['pointerdown', 'keydown', 'wheel'];
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    start.classList.remove('is-visible');
    unsubscribe();
    for (const type of events) doc.removeEventListener(type, finish, true);
  };
  const timer = setTimeout(() => { if (!done && store.get().mode === 'overview') start.classList.add('is-visible'); }, delay);
  const unsubscribe = store.subscribe(finish);
  for (const type of events) doc.addEventListener(type, finish, { capture: true, passive: true });
  return { start, explode, finish };
}
