import { getParts, getProjects, getSite, maybe, t, onLocaleChange } from '../content/index.js';
import { h, icon, partLabel } from './dom.js';
import { renderPartBody } from './panel.js';
import { projectHref, renderProjectDetail } from './projects.js';

/** The 2D version (REQ-060, User Flow §5): the same header and contact, then
 *  the six sections as numbered blocks with all content, rendered from the
 *  same data as the 3D panels. Used when WebGL is missing, the model fails to
 *  load, or the visitor picks it on a slow connection.
 *  reason: 'no-webgl' | 'load-error' | 'chosen' */
let stopRelabel = null;

export function showFallback(reason, doc = document, { relabel = false } = {}) {
  doc.body.classList.remove('is-entering'); // the 2D page shows its header straight away
  doc.body.classList.add('is-fallback');
  doc.body.dataset.fallback = reason;
  doc.getElementById('stage')?.setAttribute('hidden', '');

  // In 2D the name is the page heading.
  const name = doc.querySelector('.identity__name');
  if (name && name.tagName !== 'H1') name.replaceWith(h('h1', { class: 'identity__name', text: getSite().name }));

  const chosen = reason === 'chosen';
  const notice = h('div', { class: 'flat__notice', role: chosen ? null : 'alert' },
    h('p', { class: 'flat__notice-text', text: t(chosen ? 'fallback.chosen' : 'fallback.error') }),
    h('button', { type: 'button', class: 'button', onclick: () => location.reload() }, t(chosen ? 'fallback.open3d' : 'fallback.retry')),
  );

  const main = h('main', { class: 'flat', id: 'main' }, notice, getParts().map(section));
  doc.body.appendChild(main);
  stopRelabel?.();
  stopRelabel = onLocaleChange(() => {
    const y = doc.defaultView?.scrollY ?? 0;
    main.remove();
    showFallback(reason, doc, { relabel: true });
    doc.defaultView?.scrollTo({ top: y, behavior: 'instant' }); // not smooth: the reader stays where they were
  });

  // Choosing the 2D version removes the button that had focus; continue from the
  // notice instead of the top of the page (T10.6).
  if (chosen && (!doc.activeElement || doc.activeElement === doc.body)) {
    const text = notice.querySelector('.flat__notice-text');
    text.tabIndex = -1;
    text.focus({ preventScroll: true });
  }

  // A deep link (#left-arm, #right-arm/tidehaven) lands on its section.
  const target = location.hash && doc.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (target && !relabel) requestAnimationFrame(() => target.scrollIntoView());
  return main;
}

function section(part) {
  const titleId = `${part.slug}-title`;
  const intro = maybe(`parts.${part.id}.intro`);
  return h('section', { class: 'flat__section', id: part.slug, 'aria-labelledby': titleId },
    h('p', { class: 'panel__eyebrow' }, partLabel(part.number, t(`parts.${part.id}.label`))),
    h('h2', { class: 'flat__title', id: titleId, text: t(`parts.${part.id}.title`) }),
    intro ? h('p', { class: 'panel__intro', text: intro }) : null,
    h('div', { class: 'flat__body' }, renderPartBody(part.id)),
    part.panel === 'projects' ? getProjects().map(project) : null,
  );
}

function project(p) {
  return h('article', { class: 'flat__project', id: projectHref(p.id).slice(1), 'aria-labelledby': `project-${p.id}-title` },
    h('p', { class: 'panel__eyebrow' }, h('a', { class: 'panel__back', href: '#right-arm' }, icon('left'), h('span', { text: t('panel.allProjects') }))),
    h('h3', { class: 'flat__project-title', id: `project-${p.id}-title`, text: p.name }),
    h('p', { class: 'panel__intro', text: t(`projects.${p.id}.line`) }),
    renderProjectDetail(p.id, { headingLevel: 4 }),
  );
}
