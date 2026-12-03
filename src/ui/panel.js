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
  // Phones (DEC-045): the panel opens as a small peek bar over the figure; "Read"
  // grows it to show the content, "Show less" shrinks it again.
  body.id = 'panel-body';
  const read = h('button', { type: 'button', class: 'button panel__read', 'aria-controls': 'panel-body', 'aria-expanded': 'false', onclick: () => setReading(!reading) });
  const root = h('section', { class: 'panel', id: 'panel', 'aria-labelledby': 'panel-title' }, close, scroller, read, footer);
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
  let reading = false;
  const phone = typeof matchMedia === 'function' ? matchMedia('(max-width: 767px)') : null;

  // How much of the screen the panel covers at the bottom on phones, so the
  // camera can frame the part above it (DEC-045). 0 when closed or on larger screens.
  const reportCover = () => {
    if (!onCover) return;
    const view = doc.defaultView;
    onCover(phone?.matches && isOpen && view ? view.innerHeight - root.offsetTop : 0);
  };
  const setReading = (on) => {
    reading = on;
    root.classList.toggle('is-reading', on);
    read.setAttribute('aria-expanded', String(on));
    read.replaceChildren(h('span', { text: t(on ? 'panel.less' : 'panel.read') }), icon(on ? 'down' : 'up', 16));
    if (on) scroller.scrollTop = 0;
    reportCover();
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
      // A part opens as a peek bar; a project (or a direct link to one) is content, so it opens read.
      if (!wasOpen) setReading(Boolean(state.project));
      else if (state.project && !reading) setReading(true);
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

  setReading(false);
  store.subscribe(render);
  render(store.get());
  // The panel is a non-modal region on every screen: on phones the figure and the
  // 01–06 bar stay visible around the peek bar (DEC-045 replaces the phone dialog of DEC-043).
  phone?.addEventListener?.('change', reportCover);

  return { root, render, get isOpen() { return isOpen; }, get reading() { return reading; }, setReading };
}
