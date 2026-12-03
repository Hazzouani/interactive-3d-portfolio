import { getParts, t, tf } from '../content/index.js';
import { h } from './dom.js';

/** The section nav 01–06 (REQ-059): a real list of links that reaches every
 *  section without the 3D model. Each link is a deep link (#left-arm): in 3D
 *  the router opens the part, in the 2D version the browser scrolls to it. */
export function renderNav(doc = document) {
  const nav = doc.getElementById('sections');
  nav.classList.add('sections');
  nav.setAttribute('aria-label', t('nav.label'));
  const links = new Map();
  const list = h('ol', { class: 'sections__list' }, getParts().map((part) => {
    const label = t(`parts.${part.id}.label`);
    const link = h('a', {
      class: 'sections__link', href: `#${part.slug}`, 'data-part': part.id,
      'aria-label': tf('a11y.navItem', { number: part.number, label, title: t(`parts.${part.id}.title`) }),
    }, h('span', { class: 'sections__number', text: part.number }), h('span', { class: 'sections__name', text: label }));
    links.set(part.id, link);
    return h('li', { class: 'sections__item' }, link);
  }));
  nav.replaceChildren(list);

  return {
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
