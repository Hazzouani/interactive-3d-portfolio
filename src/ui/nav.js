import { getParts, t, tf } from '../content/index.js';
import { h } from './dom.js';

/** The section nav 01–06 (REQ-059): a real list of links that reaches every
 *  section without the 3D model. Each link is a deep link (#left-arm): in 3D
 *  the router opens the part, in the 2D version the browser scrolls to it. */
export function renderNav(doc = document) {
  const nav = doc.getElementById('sections');
  nav.classList.add('sections');
  const links = new Map();
  const names = new Map();
  const list = h('ol', { class: 'sections__list' }, getParts().map((part) => {
    const name = h('span', { class: 'sections__name' });
    const link = h('a', { class: 'sections__link', href: `#${part.slug}`, 'data-part': part.id },
      h('span', { class: 'sections__number', text: part.number }), name);
    links.set(part.id, link);
    names.set(part.id, name);
    return h('li', { class: 'sections__item' }, link);
  }));
  nav.replaceChildren(list);

  /** Writes the text in the current language (also after a language switch). */
  const refresh = () => {
    nav.setAttribute('aria-label', t('nav.label'));
    for (const part of getParts()) {
      const label = t(`parts.${part.id}.label`);
      names.get(part.id).textContent = label;
      links.get(part.id).setAttribute('aria-label', tf('a11y.navItem', { number: part.number, label, title: t(`parts.${part.id}.title`) }));
    }
  };
  refresh();

  return {
    refresh,
    /** Marks the open part (blue, underlined). */
    setActive(id) {
      for (const [partId, link] of links) {
        if (partId === id) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      }
    },
  };
}

/** Follows the interaction state. */
export function connectNav(nav, store) {
  const sync = (state) => nav.setActive(state.mode === 'selected' ? state.selected : null);
  store.subscribe(sync);
  sync(store.get());
}
