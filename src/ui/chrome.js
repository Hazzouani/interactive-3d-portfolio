// Identity, contact (always visible, REQ-024) and the section nav (REQ-059).
// Text comes from content only. Needs no 3D, so the 2D version uses it too.
import { getSite, t } from '../content/index.js';
import { renderNav } from './nav.js';

export function renderChrome(doc = document) {
  const site = getSite();

  const identity = doc.getElementById('identity');
  identity.replaceChildren(
    el(doc, 'p', 'identity__name', site.name),
    el(doc, 'p', 'identity__role', t('identity.role')),
  );

  const contact = doc.getElementById('contact');
  contact.setAttribute('aria-label', t('contact.label'));
  const email = el(doc, 'a', null, t('contact.email'));
  email.href = `mailto:${site.contact.email}`;
  const github = el(doc, 'a', null, t('contact.github'));
  github.href = site.contact.github;
  // External sites open in a new tab, so leaving doesn't end the visit (DEC-044).
  github.target = '_blank';
  github.rel = 'noopener';
  github.append(el(doc, 'span', 'visually-hidden', ` ${t('a11y.newTab')}`));
  contact.replaceChildren(email, doc.createTextNode(' · '), github);

  for (const node of doc.querySelectorAll('[data-text]')) node.textContent = t(node.dataset.text);
  doc.getElementById('stage').setAttribute('aria-label', t('a11y.stage'));

  // The skip link moves focus to the section list without changing the address:
  // "#sections" isn't a state, so the router closed an open panel (BUG-008).
  doc.querySelector('.skip-link')?.addEventListener('click', (e) => {
    const target = doc.getElementById('sections');
    if (!target) return;
    e.preventDefault();
    target.focus();
  });

  return { nav: renderNav(doc) };
}

function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}
