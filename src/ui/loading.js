import { t } from '../content/index.js';
import { prefersReducedMotion } from '../animation/tween.js';

/** The black loading screen (Design System §6): a 000–100 counter and a blue
 *  progress line. Shows real progress only; no artificial delay (REQ-054).
 *  After 12 s a quiet "View 2D version" link appears (User Flow §1). */
export function createLoadingScreen({ doc = document, onChoose2D, slowAfter = 12000 } = {}) {
  const root = doc.createElement('div');
  root.className = 'loading';
  root.innerHTML = '<div class="loading__meter" role="progressbar" aria-valuemin="0" aria-valuemax="100"><p class="loading__counter">000</p><p class="loading__label"></p></div><button type="button" class="loading__alt" hidden></button><div class="loading__bar"><span></span></div>';
  const meter = root.querySelector('.loading__meter');
  meter.setAttribute('aria-label', t('loading.progress'));
  root.querySelector('.loading__label').textContent = t('loading.label');
  doc.body.appendChild(root);
  const counter = root.querySelector('.loading__counter');
  const bar = root.querySelector('.loading__bar span');

  const alt = root.querySelector('.loading__alt');
  alt.textContent = t('loading.view2d');
  let slowTimer = null;
  if (onChoose2D) {
    alt.addEventListener('click', () => { clearTimeout(slowTimer); onChoose2D(); });
    slowTimer = setTimeout(() => { alt.hidden = false; }, slowAfter);
  }

  return {
    progress(p) {
      const value = Math.round(Math.max(0, Math.min(1, p)) * 100);
      counter.textContent = String(value).padStart(3, '0');
      bar.style.transform = `scaleX(${value / 100})`;
      meter.setAttribute('aria-valuenow', String(value));
    },
    done() {
      clearTimeout(slowTimer);
      this.progress(1);
      if (prefersReducedMotion()) { root.remove(); return; }
      root.classList.add('is-done');
      root.addEventListener('transitionend', () => root.remove(), { once: true });
      setTimeout(() => root.remove(), 800); // in case transitionend never fires
    },
    remove() { clearTimeout(slowTimer); root.remove(); },
  };
}
