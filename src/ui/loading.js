import { getSite, t } from '../content/index.js';
import { prefersReducedMotion } from '../animation/tween.js';
import { h } from './dom.js';
import { projectBrain, STILL_ANGLE, TURN_MS } from './spinningBrain.js';

const NS = 'http://www.w3.org/2000/svg';
/** The glass head as seen from the front: a hexagon, point up (viewBox -30…30). */
const HEX = '0,-22 19,-11 19,11 0,22 -19,11 -19,-11';
const HEX_SHARE = 44 / 60; // the hexagon's height as a share of the SVG box
const GLASS = ['-19,-11 -8,0 0,-22 10,2 19,-11', '-8,0 0,22 10,2 19,11', '-8,0 10,2', '-19,11 -8,0'];
const IGNORED_KEYS = new Set(['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

/** The head takes at least this long to draw itself (DEC-042), so visitors see
 *  it even when the figure downloads in a flash. It never runs ahead of the
 *  real download: on a slow connection the drawing follows the real progress. */
export const LOADING_MIN_MS = 5000;
/** A click or key press, once the figure has really loaded, finishes the drawing this quickly. */
export const FAST_FORWARD_MS = 400;
/** The shape of the paced drawing: quick at first, a short stall, a slower stretch
 *  and a quick finish, so it reads like a real download. [share of time, progress]. */
const PACE = [[0, 0], [0.1, 0.14], [0.22, 0.31], [0.3, 0.38], [0.42, 0.41], [0.6, 0.62], [0.72, 0.7], [0.8, 0.74], [0.92, 0.93], [1, 1]];

/** What the outline shows at time `now`: the paced drawing, sped up once the
 *  visitor asks (fastForward = { at, from }), but never ahead of the real download. */
export function shownProgress({ now, startedAt, minDuration, real, fastForward = null }) {
  let target = minDuration > 0 ? pacedProgress((now - startedAt) / minDuration) : 1;
  if (fastForward) target = Math.max(target, fastForward.from + (1 - fastForward.from) * Math.max(0, Math.min(1, (now - fastForward.at) / FAST_FORWARD_MS)));
  return Math.min(real, target);
}

/** Paced progress (0–1) at share u (0–1) of the minimum loading time. */
export function pacedProgress(u) {
  if (!(u > 0)) return 0;
  if (u >= 1) return 1;
  for (let i = 1; i < PACE.length; i++) {
    const [u1, p1] = PACE[i];
    if (u <= u1) {
      const [u0, p0] = PACE[i - 1];
      return p0 + (p1 - p0) * ((u - u0) / (u1 - u0));
    }
  }
  return 1;
}

const svgEl = (tag, attrs) => {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
};

/** The black loading screen where the glass head draws itself (DEC-039).
 *  The outline is paced over at least minDuration ms but never runs ahead of
 *  the real download (REQ-054, DEC-042); at 100% the brain switches on and the
 *  status line gives way to Enter and the sound choice, so this is also the
 *  start screen. After 12 s of real loading a quiet "View 2D version" link appears. */
export function createLoadingScreen({ doc = document, onChoose2D, slowAfter = 12000, minDuration = LOADING_MIN_MS } = {}) {
  const svg = svgEl('svg', { class: 'loading__svg', viewBox: '-30 -30 60 60', 'aria-hidden': 'true' });
  // Hicham's brain, turning slowly so it shows the front and the side (DEC-052):
  // a wireframe while loading, flat-shaded facets once ready. Still under reduced motion.
  const brain = svgEl('g', { class: 'loading__brain' });
  const facets = [];
  const drawBrain = (angle) => {
    const shown = projectBrain(angle);
    while (facets.length < shown.length) { const p = svgEl('polygon', {}); facets.push(p); brain.append(p); }
    shown.forEach((f, i) => {
      facets[i].setAttribute('points', f.points.map((n) => n.toFixed(1)).join(' '));
      facets[i].style.fill = `color-mix(in srgb, var(--model-facet-light) ${Math.round(f.shade * 100)}%, var(--model-facet-base))`;
    });
    for (let i = shown.length; i < facets.length; i++) facets[i].setAttribute('points', '');
  };
  let spin = 0;
  const spinStart = performance.now();
  const turn = () => { drawBrain(STILL_ANGLE + ((performance.now() - spinStart) / TURN_MS) * Math.PI * 2); spin = requestAnimationFrame(turn); };
  if (prefersReducedMotion()) drawBrain(STILL_ANGLE); else turn();
  const glass = svgEl('g', { class: 'loading__glass' });
  for (const points of GLASS) glass.append(svgEl('polyline', { points }));
  const outline = svgEl('polygon', { class: 'loading__progress', points: HEX, pathLength: '100' });
  svg.append(brain, svgEl('polygon', { class: 'loading__track', points: HEX }), glass, outline);

  const counter = h('span', { class: 'loading__counter', text: '000' });
  const status = h('p', {
    class: 'loading__status', role: 'progressbar', 'aria-label': t('loading.progress'),
    'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0',
  }, h('span', { text: t('loading.label') }), counter);

  let soundOn = true; // DEC-048: sound is on unless the visitor picks off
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

  let real = 0; // the real download, 0–1
  let shown = -1; // what the outline and counter show
  let fastForward = null; // { at, from } once the visitor asks to hurry
  let pendingReady = null;
  let raf = 0;
  const startedAt = performance.now();

  let slowTimer = null;
  if (onChoose2D) {
    alt.addEventListener('click', () => { clearTimeout(slowTimer); onChoose2D(); });
    slowTimer = setTimeout(() => { if (real < 1) alt.hidden = false; }, slowAfter); // only for a really slow download
  }

  const render = (p) => {
    const value = Math.round(Math.max(0, Math.min(1, p)) * 100);
    if (value === Math.round(shown * 100)) return;
    shown = value / 100;
    counter.textContent = String(value).padStart(3, '0');
    outline.style.strokeDashoffset = String(100 - value);
    status.setAttribute('aria-valuenow', String(value));
  };

  const tick = () => {
    render(shownProgress({ now: performance.now(), startedAt, minDuration, real, fastForward }));
    if (shown >= 1 && pendingReady) { const run = pendingReady; pendingReady = null; run(); return; }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  // While the head draws: keys don't reach the part shortcuts underneath, and once
  // the figure has really loaded, a click or key press finishes the drawing.
  const onEarlyInput = (e) => {
    if (e.type === 'keydown') {
      if (IGNORED_KEYS.has(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target instanceof Element && e.target.closest('.loading button')) return; // let the 2D link work
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    if (real >= 1 && !fastForward) fastForward = { at: performance.now(), from: Math.max(0, shown) };
  };
  window.addEventListener('keydown', onEarlyInput, true);
  window.addEventListener('pointerdown', onEarlyInput, true);
  const stopEarly = () => {
    window.removeEventListener('keydown', onEarlyInput, true);
    window.removeEventListener('pointerdown', onEarlyInput, true);
  };

  let removed = false;
  let stopListening = () => {};
  const remove = () => {
    if (removed) return;
    removed = true;
    cancelAnimationFrame(raf);
    cancelAnimationFrame(spin);
    clearTimeout(slowTimer);
    stopEarly();
    stopListening();
    root.remove();
  };

  const showReady = (onEnter) => {
    stopEarly();
    clearTimeout(slowTimer);
    alt.hidden = true;
    render(1);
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
    // the visitor has already moved focus somewhere. On a slow device the fade can
    // start late, so keep trying for a moment instead of trying once (BUG-011).
    let tries = 0;
    const focusEnter = () => {
      if (entered || removed) return;
      const active = doc.activeElement;
      if (active === enterButton || (active && active !== doc.body)) return;
      enterButton.focus({ preventScroll: true });
      if (doc.activeElement !== enterButton && ++tries < 12) setTimeout(focusEnter, 150);
    };
    setTimeout(focusEnter, 250);
  };

  return {
    /** The real download progress, 0–1. */
    progress(p) { real = Math.max(real, Math.max(0, Math.min(1, p))); },

    /** Loading is done. Once the drawing has caught up, close the outline, switch
     *  the brain on and offer Enter. Enter, a click on it, or any other key
     *  (except Tab and modifiers) calls onEnter(soundOn) once. */
    ready({ onEnter }) {
      real = 1;
      pendingReady = () => showReady(onEnter);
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
      cancelAnimationFrame(raf);
      clearTimeout(slowTimer);
      stopEarly();
      if (typeof root.animate === 'function') await root.animate([{ opacity: 1 }, { opacity: 0 }], { duration, fill: 'forwards' }).finished.catch(() => {});
      remove();
    },

    remove,
  };
}
