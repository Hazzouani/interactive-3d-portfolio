import { cycle, getPart, getParts, getProject, getProjects, maybe, t, tf } from '../content/index.js';
import { h, icon, partLabel, replay } from './dom.js';
import { renderBlocks } from './blocks.js';
import { renderSkills } from './skills.js';
import { projectHref, renderProjectDetail, renderProjectGrid } from './projects.js';

/** The body of a part's section, by layout type (User Flow §3). Shared by the
 *  3D panel and the 2D version. */
export function renderPartBody(partId) {
  const part = getPart(partId);
  if (part?.panel === 'blocks') return renderBlocks(partId);
  if (part?.panel === 'skills') return renderSkills(partId);
  return renderProjectGrid();
}

/** The content panel (Design System §6): a floating white card on the right
 *  (desktop/tablet) or a sheet from the bottom (mobile). It only reads the
 *  interaction state; every link in it is a deep link (#left-arm,
 *  #right-arm/tidehaven), so the router turns clicks into state changes. */
export function createPanel(store, { doc = document, container = doc.querySelector('.chrome') } = {}) {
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
  // On phones the panel covers the screen, so it behaves as a modal dialog:
  // Tab stays inside it until it's closed with × or Esc (User Flow §5, T09.4).
  // On larger screens it's a non-modal region beside the figure.
  const phone = typeof matchMedia === 'function' ? matchMedia('(max-width: 767px)') : null;
  const applyRole = () => {
    if (phone?.matches) { root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); }
    else { root.removeAttribute('role'); root.removeAttribute('aria-modal'); }
  };
  phone?.addEventListener?.('change', applyRole);
  applyRole();
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !phone?.matches || !isOpen) return;
    const items = [...root.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((el) => el.getClientRects().length > 0);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const inList = items.includes(doc.activeElement);
    if (e.shiftKey && (doc.activeElement === first || !inList)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (doc.activeElement === last || !inList)) { e.preventDefault(); first.focus(); }
  });

  return { root, render, get isOpen() { return isOpen; } };
}
