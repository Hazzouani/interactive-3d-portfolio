import { getSite, t } from '../content/index.js';
import { prefersReducedMotion } from '../animation/tween.js';
import { h } from './dom.js';

const NS = 'http://www.w3.org/2000/svg';
/** The glass head as seen from the front: a hexagon, point up (viewBox -30…30). */
const HEX = '0,-22 19,-11 19,11 0,22 -19,11 -19,-11';
const HEX_SHARE = 44 / 60; // the hexagon's height as a share of the SVG box
const GLASS = ['-19,-11 -8,0 0,-22 10,2 19,-11', '-8,0 0,22 10,2 19,11', '-8,0 10,2', '-19,11 -8,0'];
const BRAIN = [['tone-1', '0,-9 8,-5 9,3 0,6 -8,2'], ['tone-2', '-8,2 0,6 2,10 -7,8'], ['tone-3', '0,6 9,3 2,10']];
const IGNORED_KEYS = new Set(['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

const svgEl = (tag, attrs) => {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
};

/** The black loading screen where the glass head draws itself (DEC-039).
 *  The outline follows the real download (REQ-054); at 100% the brain switches
 *  on and the status line gives way to Enter and the sound choice, so this is
 *  also the start screen. After 12 s a quiet "View 2D version" link appears. */
export function createLoadingScreen({ doc = document, onChoose2D, slowAfter = 12000 } = {}) {
  const svg = svgEl('svg', { class: 'loading__svg', viewBox: '-30 -30 60 60', 'aria-hidden': 'true' });
  const brain = svgEl('g', { class: 'loading__brain' });
  for (const [tone, points] of BRAIN) brain.append(svgEl('polygon', { class: tone, points }));
  const glass = svgEl('g', { class: 'loading__glass' });
  for (const points of GLASS) glass.append(svgEl('polyline', { points }));
  const outline = svgEl('polygon', { class: 'loading__progress', points: HEX, pathLength: '100' });
  svg.append(brain, svgEl('polygon', { class: 'loading__track', points: HEX }), glass, outline);

  const counter = h('span', { class: 'loading__counter', text: '000' });
  const status = h('p', {
    class: 'loading__status', role: 'progressbar', 'aria-label': t('loading.progress'),
    'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0',
  }, h('span', { text: t('loading.label') }), counter);

  let soundOn = false;
  const soundButtons = [false, true].map((on) => h('button', {
    type: 'button', class: 'loading__sound-option', 'aria-pressed': String(on === soundOn),
    text: t(on ? 'start.soundOn' : 'start.soundOff'),
    onclick: () => { soundOn = on; for (const b of soundButtons) b.setAttribute('aria-pressed', String(b === soundButtons[on ? 1 : 0])); },
  }));
  const enterButton = h('button', { type: 'button', class: 'loading__enter', text: t('start.enter') });
  const ready = h('div', { class: 'loading__ready' },
    enterButton,
    h('p', { class: 'loading__sound', role: 'group', 'aria-label': t('start.sound') },
      h('span', { text: t('start.sound') }), ' ', soundButtons[0], ' · ', soundButtons[1]));

  const alt = h('button', { type: 'button', class: 'loading__alt', hidden: true, text: t('loading.view2d') });
  const root = h('div', { class: 'loading' },
    h('div', { class: 'loading__head' }, svg),
    h('p', { class: 'loading__name', text: getSite().name }),
    h('p', { class: 'loading__role', text: t('identity.role') }),
    h('div', { class: 'loading__slot' }, status, ready),
    alt);
  doc.body.appendChild(root);

  let slowTimer = null;
  if (onChoose2D) {
    alt.addEventListener('click', () => { clearTimeout(slowTimer); onChoose2D(); });
    slowTimer = setTimeout(() => { alt.hidden = false; }, slowAfter);
  }

  const progress = (p) => {
    const value = Math.round(Math.max(0, Math.min(1, p)) * 100);
    counter.textContent = String(value).padStart(3, '0');
    outline.style.strokeDashoffset = String(100 - value);
    status.setAttribute('aria-valuenow', String(value));
  };

  let removed = false;
  let stopListening = () => {};
  const remove = () => { if (removed) return; removed = true; clearTimeout(slowTimer); stopListening(); root.remove(); };

  return {
    progress,

    /** Loading is done: close the outline, switch the brain on, offer Enter.
     *  Enter, a click on it, or any other key (except Tab and modifiers) calls
     *  onEnter(soundOn) once. */
    ready({ onEnter }) {
      clearTimeout(slowTimer);
      alt.hidden = true;
      progress(1);
      root.classList.add('is-ready');
      let entered = false;
      const go = () => { if (entered) return; entered = true; stopListening(); onEnter?.(soundOn); };
      const onKey = (e) => {
        if (IGNORED_KEYS.has(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.target instanceof Element && e.target.closest('.loading__sound') && (e.key === 'Enter' || e.key === ' ')) return; // let the sound buttons work
        e.preventDefault(); // keeps the part shortcuts (1–6, E) from firing underneath
        e.stopImmediatePropagation();
        go();
      };
      enterButton.addEventListener('click', go);
      window.addEventListener('keydown', onKey, true);
      stopListening = () => window.removeEventListener('keydown', onKey, true);
      // Focus Enter once it has faded in (a hidden button can't take focus), unless
      // the visitor has already moved focus somewhere.
      setTimeout(() => {
        if (!entered && (doc.activeElement === doc.body || !doc.activeElement)) enterButton.focus({ preventScroll: true });
      }, 250);
    },

    /** Moves the drawn head onto the 3D head ({ x, y, size } in CSS pixels) while
     *  the text fades and the black backdrop clears, then fades the drawing out
     *  over the real head underneath (DEC-039). */
    async handoff(target) {
      root.classList.add('is-leaving');
      const box = svg.getBoundingClientRect();
      const fromX = box.left + box.width / 2;
      const fromY = box.top + box.height / 2;
      const scale = target ? target.size / (box.height * HEX_SHARE) : 1;
      const move = target ? `translate(${target.x - fromX}px, ${target.y - fromY}px) scale(${scale})` : 'none';
      if (typeof svg.animate !== 'function' || prefersReducedMotion()) return;
      await svg.animate([{ transform: 'none' }, { transform: move }], { duration: 700, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' }).finished;
      await svg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }).finished;
    },

    /** Fades the whole screen out (deep links and reduced motion), then removes it. */
    async leave(duration = 450) {
      if (removed) return;
      clearTimeout(slowTimer);
      if (typeof root.animate === 'function') await root.animate([{ opacity: 1 }, { opacity: 0 }], { duration, fill: 'forwards' }).finished.catch(() => {});
      remove();
    },

    remove,
  };
}
