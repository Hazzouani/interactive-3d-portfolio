// Identity and contact (always visible, REQ-024). Text comes from content only.
import { getSite, t } from '../content/index.js';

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
  github.rel = 'noopener';
  contact.replaceChildren(email, doc.createTextNode(' · '), github);

  for (const node of doc.querySelectorAll('[data-text]')) node.textContent = t(node.dataset.text);
  doc.getElementById('stage').setAttribute('aria-label', t('a11y.stage'));
}

function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}
