// Identity, contact with the language switch (always visible, REQ-024, DEC-071)
// and the section nav (REQ-059). Text comes from content only. Needs no 3D, so
// the 2D version uses it too. Built once; a language switch only updates the text.
import { getLocale, getLocales, getSite, onLocaleChange, t } from '../content/index.js';
import { switchLocale } from '../app/locale.js';
import { renderNav } from './nav.js';

export function renderChrome(doc = document) {
  const site = getSite();

  const role = el(doc, 'p', 'identity__role');
  doc.getElementById('identity').replaceChildren(el(doc, 'p', 'identity__name', site.name), role);

  const contact = doc.getElementById('contact');
  const email = el(doc, 'a');
  email.href = `mailto:${site.contact.email}`;
  const githubText = doc.createTextNode('');
  const githubHint = el(doc, 'span', 'visually-hidden');
  const github = el(doc, 'a');
  github.href = site.contact.github;
  // External sites open in a new tab, so leaving doesn't end the visit (DEC-044).
  github.target = '_blank';
  github.rel = 'noopener';
  github.append(githubText, githubHint);

  // EN | NL: each button names its language in that language, so a visitor who
  // can't read the current one still finds their own (DEC-071).
  const languages = getLocales();
  const lang = el(doc, 'span', 'lang');
  lang.setAttribute('role', 'group');
  const buttons = languages.map((code) => {
    const button = el(doc, 'button', 'lang__option', code.toUpperCase());
    button.type = 'button';
    button.lang = code;
    button.addEventListener('click', () => switchLocale(code));
    return button;
  });
  buttons.forEach((button, i) => { if (i) lang.append(el(doc, 'span', 'lang__divider', '|')); lang.append(button); });
  lang.querySelectorAll('.lang__divider').forEach((d) => d.setAttribute('aria-hidden', 'true'));
  contact.replaceChildren(email, doc.createTextNode(' · '), github, ...(languages.length > 1 ? [lang] : []));

  const refresh = () => {
    role.textContent = t('identity.role');
    contact.setAttribute('aria-label', t('contact.label'));
    email.textContent = t('contact.email');
    githubText.textContent = t('contact.github');
    githubHint.textContent = ` ${t('a11y.newTab')}`;
    lang.setAttribute('aria-label', t('language.label'));
    buttons.forEach((button, i) => {
      button.setAttribute('aria-label', t(`language.${languages[i]}`));
      button.setAttribute('aria-pressed', String(languages[i] === getLocale()));
    });
    for (const node of doc.querySelectorAll('[data-text]')) node.textContent = t(node.dataset.text);
    doc.getElementById('stage')?.setAttribute('aria-label', t('a11y.stage'));
  };
  refresh();

  // The skip link moves focus to the section list without changing the address:
  // "#sections" isn't a state, so the router closed an open panel (BUG-008).
  doc.querySelector('.skip-link')?.addEventListener('click', (e) => {
    const target = doc.getElementById('sections');
    if (!target) return;
    e.preventDefault();
    target.focus();
  });

  const nav = renderNav(doc);
  onLocaleChange(() => { refresh(); nav.refresh(); });
  return { nav };
}

function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
