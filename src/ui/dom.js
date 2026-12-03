/** Tiny DOM helpers. Content is always set as text, never as HTML, so text
 *  from the content files can't inject markup. */

/** h('a', { class: 'x', href: '#y', text: 'Label', onclick }, ...children) */
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'style') node.style.cssText = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  append(node, children);
  return node;
}

function append(node, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : String(child));
  }
}

const NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  close: 'M4 4l8 8M12 4l-8 8',
  left: 'M13 8H3M7 4L3 8l4 4',
  right: 'M3 8h10M9 4l4 4-4 4',
  up: 'M4 10l4-4 4 4',
  down: 'M4 6l4 4 4-4',
  external: 'M9.5 2.5h4v4M13.5 2.5L7.5 8.5M11.5 9.5v4h-9v-9h4',
  sound: 'M2.5 6.5v3h2.5l3.5 3v-9l-3.5 3zM11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.6a6 6 0 0 1 0 8.8',
  mute: 'M2.5 6.5v3h2.5l3.5 3v-9l-3.5 3zM11 6l3.5 4M14.5 6L11 10',
};

/** Thin line icons, 1.5 px stroke (Design System §6: close, arrows, external link). */
export function icon(name, size = 16) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', `icon icon--${name}`);
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', ICONS[name]);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.5');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

/** Restart a CSS enter animation on `node` (used for the panel cross-fade). */
export function replay(node, className = 'is-entering') {
  node.classList.remove(className);
  void node.offsetWidth; // force a style flush so the animation starts again
  node.classList.add(className);
}

/** A part's label as "03 — Left arm": the number in DM Mono, the name in Inter. */
export function partLabel(number, name, className = 'part-label') {
  return h('span', { class: className }, h('span', { class: `${className}__number`, text: `${number} —` }), ' ', h('span', { class: `${className}__name`, text: name }));
}
