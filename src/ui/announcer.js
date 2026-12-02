/** A polite live region so screen readers hear state changes (REQ-064). */
export function createAnnouncer(doc = document) {
  const region = doc.createElement('div');
  region.className = 'visually-hidden';
  region.setAttribute('aria-live', 'polite');
  region.setAttribute('role', 'status');
  doc.body.appendChild(region);
  return (text) => { region.textContent = ''; requestAnimationFrame(() => { region.textContent = text; }); };
}
