/** Keyboard shortcuts (User Flow §4): 1–6 parts · E explode · Esc up one level ·
 *  ← / → previous / next part while one is selected. */
import { PART_IDS } from '../model/parts.js';

export function connectKeyboard(store, doc = document) {
  doc.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
    const n = Number(e.key);
    if (n >= 1 && n <= 6) { store.dispatch({ type: 'select', part: PART_IDS[n - 1], force: true }); return; }
    if (e.key === 'e' || e.key === 'E') { store.dispatch({ type: 'toggleExplode' }); return; }
    if (e.key === 'Escape') { store.dispatch({ type: 'back' }); return; }
    if (store.get().mode === 'selected' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      store.dispatch({ type: 'step', delta: e.key === 'ArrowRight' ? 1 : -1 });
      e.preventDefault();
    }
  });
}
