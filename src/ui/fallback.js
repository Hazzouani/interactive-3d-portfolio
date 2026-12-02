import { getSite, t } from '../content/index.js';

/** Shown when the 3D view can't run (no WebGL, or the model failed to load).
 *  For now: a message, contact links and a retry button. The complete 2D
 *  version with all content is built in Phase 7 (T07.14, REQ-060). */
export function showFallback(reason, doc = document) {
  doc.body.classList.add('is-fallback');
  doc.body.dataset.fallback = reason;
  const site = getSite();
  const box = doc.createElement('section');
  box.className = 'fallback';
  box.setAttribute('role', 'alert');
  box.innerHTML = '<h1 class="fallback__title"></h1><p class="fallback__text"></p><p class="fallback__contact"><a data-k="email"></a> · <a data-k="github"></a></p><button type="button" class="button"></button>';
  box.querySelector('.fallback__title').textContent = t('fallback.title');
  box.querySelector('.fallback__text').textContent = t('fallback.text');
  const email = box.querySelector('[data-k="email"]');
  email.href = `mailto:${site.contact.email}`; email.textContent = t('contact.email');
  const github = box.querySelector('[data-k="github"]');
  github.href = site.contact.github; github.textContent = t('contact.github');
  const retry = box.querySelector('button');
  retry.textContent = t('fallback.retry');
  retry.addEventListener('click', () => location.reload());
  doc.body.appendChild(box);
  return box;
}
