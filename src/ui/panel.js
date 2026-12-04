import { cycle, getPart, getParts, getProject, getProjects, getSite, maybe, t, tf, onLocaleChange } from '../content/index.js';
import { h, icon, partLabel, replay } from './dom.js';
import { renderBlocks } from './blocks.js';
import { renderSkills } from './skills.js';
import { projectHref, renderProjectDetail, renderProjectGrid } from './projects.js';

/** The body of a part's section, by layout type (User Flow §3). Shared by the
 *  3D panel and the 2D version. */
export function renderPartBody(partId) {
  const part = getPart(partId);
  const body = part?.panel === 'blocks' ? renderBlocks(partId) : part?.panel === 'skills' ? renderSkills(partId) : renderProjectGrid();
  const credits = (getSite().credits ?? []).filter((c) => c.part === partId);
  if (!credits.length) return body;
  // Models by other people are credited where they're used (CC BY, DEC-051).
  const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text, h('span', { class: 'visually-hidden', text: ` ${t('a11y.newTab')}` }));
  // A credit's label is its part, or its own (the skeleton is credited in every section, F-05).
  return h('div', { class: 'part-body' }, body, credits.map((c) => h('p', { class: 'credit' },
    `${t(`credits.${c.label ?? c.part}`)} `, link(c.url, c.title), ` ${t('credits.by')} `, link(c.authorUrl, c.author), ' (', link(c.licenseUrl, c.license), ')')));
}

/** The content panel (Design System §6): a floating white card on the right
 *  (desktop/tablet) or a sheet from the bottom (mobile). It only reads the
 *  interaction state; every link in it is a deep link (#left-arm,
 *  #right-arm/tidehaven), so the router turns clicks into state changes. */
export function createPanel(store, { doc = document, container = doc.querySelector('.chrome'), onCover } = {}) {
  const eyebrow = h('p', { class: 'panel__eyebrow' });
  const title = h('h1', { class: 'panel__title', id: 'panel-title', tabindex: '-1' });
  const intro = h('p', { class: 'panel__intro' });
  const body = h('div', { class: 'panel__body' });
  const content = h('div', { class: 'panel__content' }, h('header', { class: 'panel__header' }, eyebrow, title, intro), body);
  const scroller = h('div', { class: 'panel__scroll' }, content);
  const close = h('button', {
    type: 'button', class: 'panel__close', 'aria-label': t('panel.close'), title: t('panel.close'),
    onclick: () => store.dispatch({ type: 'reset' }),
  }, icon('close', 20));
  const prev = h('a', { class: 'panel__step panel__step--prev' });
  const next = h('a', { class: 'panel__step panel__step--next' });
  const footer = h('nav', { class: 'panel__footer', 'aria-label': t('a11y.panelNav') }, prev, next);
  // On phones the panel is a floating card over the lower part of the screen,
  // with the figure framed above it (DEC-046).
  const root = h('section', { class: 'panel', id: 'panel', 'aria-labelledby': 'panel-title' }, close, scroller, footer);
  root.inert = true;
  container.append(root);

  const setStep = (link, href, children, label) => {
    link.href = href;
    link.replaceChildren(...children);
    link.setAttribute('aria-label', label);
  };
  const stepLabel = (part) => [h('span', { class: 'panel__step-number', text: part.number }), ' ', h('span', { text: t(`parts.${part.id}.label`) })];

  function fill(state) {
    const part = getPart(state.selected);
    const project = part.id === 'rightArm' && state.project ? getProject(state.project) : null;
    if (project) {
      eyebrow.replaceChildren(h('a', { class: 'panel__back', href: '#right-arm' }, icon('left'), h('span', { text: t('panel.allProjects') })));
      title.textContent = project.name;
      setIntro(t(`projects.${project.id}.line`));
      body.replaceChildren(renderProjectDetail(project.id));
      const following = cycle(getProjects(), project.id, 1);
      setStep(prev, '#right-arm', [icon('left'), h('span', { text: t('panel.allProjects') })], t('panel.allProjects'));
      setStep(next, projectHref(following.id), [h('span', { text: following.name }), icon('right')], tf('panel.nextProject', { name: following.name }));
    } else {
      eyebrow.replaceChildren(partLabel(part.number, t(`parts.${part.id}.label`)));
      title.textContent = t(`parts.${part.id}.title`);
      setIntro(maybe(`parts.${part.id}.intro`));
      body.replaceChildren(renderPartBody(part.id));
      const parts = getParts();
      const before = cycle(parts, part.id, -1);
      const after = cycle(parts, part.id, 1);
      setStep(prev, `#${before.slug}`, [icon('left'), ...stepLabel(before)], tf('panel.previous', { number: before.number, label: t(`parts.${before.id}.label`) }));
      setStep(next, `#${after.slug}`, [...stepLabel(after), icon('right')], tf('panel.next', { number: after.number, label: t(`parts.${after.id}.label`) }));
    }
    root.dataset.part = part.id;
    root.dataset.view = project ? 'project' : part.panel;
  }

  const setIntro = (text) => { intro.textContent = text ?? ''; intro.hidden = !text; };

  let key = '';
  let isOpen = false;
  let opener = null;
  const phone = typeof matchMedia === 'function' ? matchMedia('(max-width: 767px)') : null;

  // How much of the screen the panel covers at the bottom on phones, so the
  // camera can frame the part above it (DEC-046). 0 when closed or on larger screens.
  const reportCover = () => {
    if (!onCover) return;
    const view = doc.defaultView;
    onCover(phone?.matches && isOpen && view ? view.innerHeight - root.offsetTop : 0);
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(reportCover).observe(root);

  function render(state) {
    const open = state.mode === 'selected' && Boolean(getPart(state.selected));
    const nextKey = open ? `${state.selected}/${state.project ?? ''}` : '';
    const active = doc.activeElement;
    const focusInside = root.contains(active);
    const wasOpen = isOpen;
    const prevKey = key;

    if (open && nextKey !== key) {
      key = nextKey;
      fill(state);
      scroller.scrollTop = 0;
      if (wasOpen) replay(content); // switching: the content cross-fades, the panel stays
    }
    if (open !== wasOpen) {
      isOpen = open;
      if (open) root.inert = false;
      root.classList.toggle('is-open', open);
      doc.body.classList.toggle('is-panel-open', open);
      reportCover();
    }

    // Focus (User Flow §5): opening moves focus to the title; closing returns
    // it to the control that opened the panel. The desktop panel is non-modal.
    if (open && !wasOpen) {
      opener = active && active !== doc.body && !root.contains(active) ? active : null;
      title.focus({ preventScroll: true });
    } else if (open && key !== prevKey && focusInside && !active.isConnected) {
      // The focused element was replaced: back from a project → its tile, otherwise the new title.
      const [prevPart, prevProject] = prevKey.split('/');
      const tile = prevPart === 'rightArm' && prevProject && key === 'rightArm/' ? body.querySelector(`[data-project="${prevProject}"]`) : null;
      (tile ?? title).focus({ preventScroll: true });
    } else if (!open && wasOpen) {
      if (focusInside) {
        if (opener?.isConnected) opener.focus({ preventScroll: true });
        else active.blur();
      }
      opener = null;
      root.inert = true;
      key = '';
    }
  }

  store.subscribe(render);
  render(store.get());

  // A language switch rewrites the open panel in place (DEC-071): same section, same project.
  onLocaleChange(() => {
    close.setAttribute('aria-label', t('panel.close'));
    close.title = t('panel.close');
    footer.setAttribute('aria-label', t('a11y.panelNav'));
    if (!isOpen) return;
    const top = scroller.scrollTop;
    fill(store.get());
    scroller.scrollTop = top;
  });
  // The panel is a non-modal region on every screen: on phones the figure stays
  // visible above the card (DEC-046 replaces the full-screen dialog of DEC-043).
  phone?.addEventListener?.('change', reportCover);

  return { root, render, get isOpen() { return isOpen; } };
}
