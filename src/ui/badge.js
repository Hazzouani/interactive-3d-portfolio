import { t } from '../content/index.js';

/** Marks the temporary mannequin so it is never mistaken for the final model (REQ-044). */
export function showTemporaryBadge(doc = document) {
  const badge = doc.createElement('p');
  badge.className = 'badge';
  badge.textContent = t('model.temporary');
  doc.querySelector('.chrome').appendChild(badge);
  return badge;
}
