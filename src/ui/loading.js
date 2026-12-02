import { t } from '../content/index.js';
import { prefersReducedMotion } from '../animation/tween.js';

/** The black loading screen (Design System §6): a 000–100 counter and a blue
 *  progress line. Shows real progress only; no artificial delay (REQ-054). */
export function createLoadingScreen(doc = document) {
  const root = doc.createElement('div');
  root.className = 'loading';
  root.setAttribute('role', 'progressbar');
  root.setAttribute('aria-label', t('loading.progress'));
  root.setAttribute('aria-valuemin', '0');
  root.setAttribute('aria-valuemax', '100');
  root.innerHTML = '<p class="loading__counter">000</p><p class="loading__label"></p><div class="loading__bar"><span></span></div>';
  root.querySelector('.loading__label').textContent = t('loading.label');
  doc.body.appendChild(root);
  const counter = root.querySelector('.loading__counter');
  const bar = root.querySelector('.loading__bar span');

  return {
    progress(p) {
      const value = Math.round(Math.max(0, Math.min(1, p)) * 100);
      counter.textContent = String(value).padStart(3, '0');
      bar.style.transform = `scaleX(${value / 100})`;
      root.setAttribute('aria-valuenow', String(value));
    },
    done() {
      this.progress(1);
      if (prefersReducedMotion()) { root.remove(); return; }
      root.classList.add('is-done');
      root.addEventListener('transitionend', () => root.remove(), { once: true });
      setTimeout(() => root.remove(), 800); // in case transitionend never fires
    },
    remove() { root.remove(); },
  };
}
