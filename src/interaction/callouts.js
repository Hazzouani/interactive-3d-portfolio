import * as THREE from 'three';
import { prefersReducedMotion } from '../animation/tween.js';

/** Pushes label heights apart to at least `gap` pixels, keeping their order
 *  (pure, unit-tested). ys must be sorted from top to bottom.
 * @param {number[]} ys
 * @param {number} gap
 * @returns {number[]}
 */
export function spreadLabels(ys, gap) {
  const out = [];
  for (const y of ys) out.push(out.length ? Math.max(y, out[out.length - 1] + gap) : y);
  return out;
}

/** Bone labels (F-05) sit at least this far apart vertically. */
const BONE_GAP = 24;

/** Callouts: a dot on the part, a thin line (diagonal, then horizontal) and a
 *  label "03 — Left arm" (Design System §6). HTML over the canvas, positioned
 *  every frame from 3D anchor points. Also draws the assembly readout. */
export function createCallouts(stage, doc = document) {
  const layer = doc.createElement('div');
  layer.className = 'callouts';
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = '<svg class="callouts__lines"></svg>';
  doc.querySelector('.chrome').prepend(layer);
  const svg = layer.querySelector('svg');
  const NS = 'http://www.w3.org/2000/svg';
  const items = new Map(); // key -> { data, line, dot, label }
  let readout = null;
  const v = new THREE.Vector3();
  const center = new THREE.Vector3(0, 1, 0);

  const toScreen = (world) => {
    v.copy(world).project(stage.camera);
    const { width, height } = stage.size;
    return { x: (v.x * 0.5 + 0.5) * width, y: (-v.y * 0.5 + 0.5) * height, visible: v.z < 1 };
  };

  const create = (key, data) => {
    const line = doc.createElementNS(NS, 'polyline');
    line.setAttribute('class', 'callouts__line');
    // The line grows from the part out to the label (200 ms), then the label fades in (T08.3).
    line.setAttribute('pathLength', '1');
    const dot = doc.createElementNS(NS, 'circle');
    dot.setAttribute('r', '3');
    dot.setAttribute('class', 'callouts__dot');
    svg.append(line, dot);
    const label = doc.createElement('div');
    label.className = 'callout';
    layer.appendChild(label);
    const item = { data, line, dot, label, born: performance.now() };
    items.set(key, item);
    const appear = () => { label.classList.add('is-in'); line.classList.add('is-in'); };
    if (!prefersReducedMotion()) requestAnimationFrame(appear);
    else appear();
    return item;
  };

  const fill = (item) => {
    const { number, name, chip, onChip, variant, prefix } = item.data;
    item.label.classList.toggle('callout--bone', variant === 'bone');
    item.line.classList.toggle('callouts__line--bone', variant === 'bone');
    item.label.replaceChildren();
    if (number) { const n = doc.createElement('span'); n.className = 'callout__number'; n.textContent = `${number} —`; item.label.append(n); }
    if (prefix) { const b = doc.createElement('span'); b.className = 'callout__prefix'; b.textContent = `${prefix} ·`; item.label.append(b); }
    const t = doc.createElement('span'); t.className = 'callout__name'; t.textContent = name; item.label.append(t);
    if (chip) {
      const b = doc.createElement('button'); b.type = 'button'; b.className = 'callout__chip'; b.textContent = chip;
      b.addEventListener('click', (e) => { e.stopPropagation(); onChip?.(); });
      item.label.append(b);
    }
  };

  /** The right edge labels must stay left of: the open panel (from 768 px), else the screen. */
  const rightLimit = () => {
    const { width } = stage.size;
    const panel = doc.getElementById('panel');
    if (width < 768 || !panel?.classList.contains('is-open')) return width;
    return Math.min(width, panel.getBoundingClientRect().left);
  };

  /** The left and right screen edge of a world box (a section's bones), to keep labels off it. */
  const corner = new THREE.Vector3();
  const screenSpan = (box) => {
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
      const x = toScreen(corner).x;
      min = Math.min(min, x); max = Math.max(max, x);
    }
    return { min, max };
  };

  const layout = () => {
    const mid = toScreen(center);
    const limit = rightLimit();
    const placed = [];
    const spans = new Map(); // one span per section and frame
    for (const item of items.values()) {
      const p = toScreen(item.data.anchor());
      const w = item.label.offsetWidth;
      const bone = item.data.variant === 'bone';
      // Bone labels (F-05) start past the outer edge of their section's bones, so they
      // never sit on top of the skeleton.
      let span = null;
      if (bone && item.data.clear) {
        const b = item.data.clear();
        if (b) { const k = `${b.min.x},${b.max.x}`; span = spans.get(k) ?? screenSpan(b); spans.set(k, span); }
      }
      const shape = (side) => {
        const knee = { x: p.x + side * (bone ? 44 : 36), y: p.y - (bone ? 20 : 36) };
        let endX = knee.x + side * (bone ? 56 : 44);
        if (span) endX = side > 0 ? Math.max(endX, span.max + 16) : Math.min(endX, span.min - 16);
        const end = { x: endX, y: knee.y };
        return { side, knee, end, x: side > 0 ? end.x + 8 : end.x - 8 - w };
      };
      let s = shape(item.data.side ?? (p.x >= mid.x ? 1 : -1));
      // A label that would run under the panel goes to the other side (T09.3). A bone
      // label first tries a shorter line, so long (Dutch) labels stay beside the bone.
      const over = s.x + w - (limit - 8);
      if (s.side > 0 && over > 0) {
        if (bone && s.end.x - over >= s.knee.x + 12) { s.end.x -= over; s.x -= over; } else s = shape(-1);
      }
      placed.push({ item, p, w, s, bone });
    }
    // Where bone labels show (F-05), every label on that side is spread with them, the
    // part's own callout included, so none overlap. Other views are left as they were.
    for (const side of [-1, 1]) {
      if (!placed.some((q) => q.bone && q.s.side === side)) continue;
      const group = placed.filter((q) => q.s.side === side).sort((a, b) => a.s.end.y - b.s.end.y);
      spreadLabels(group.map((q) => q.s.end.y), BONE_GAP).forEach((y, i) => { group[i].s.knee.y = y; group[i].s.end.y = y; });
    }
    for (const { item, p, w, s } of placed) {
      const { knee, end } = s;
      item.line.setAttribute('points', `${p.x},${p.y} ${knee.x},${knee.y} ${end.x},${end.y}`);
      item.dot.setAttribute('cx', p.x); item.dot.setAttribute('cy', p.y);
      const x = Math.max(8, Math.min(limit - w - 8, s.x));
      item.label.style.transform = `translate(${Math.round(x)}px, ${Math.round(end.y - 10)}px)`;
      for (const el of [item.line, item.dot, item.label]) el.style.visibility = p.visible ? '' : 'hidden';
    }
    // Hide the readout whenever there is nothing to measure, including when the
    // readout source itself was cleared (BUG-005).
    const r = readout?.();
    if (r) {
      const p = toScreen(r.position);
      readoutEl.textContent = `+${r.mm} mm`;
      readoutEl.style.transform = `translate(${Math.round(p.x + 10)}px, ${Math.round(p.y - 26)}px)`;
      readoutEl.hidden = false;
    } else readoutEl.hidden = true;
  };
  const readoutEl = doc.createElement('div');
  readoutEl.className = 'callout callout--readout is-in';
  readoutEl.hidden = true;
  layer.appendChild(readoutEl);
  stage.onFrame(layout);

  return {
    /** list: [{ key, anchor: () => Vector3, number, name, prefix?, chip?, onChip?, side?, variant? }] (variant 'bone' and prefix: F-05) */
    set(list) {
      const keep = new Set(list.map((d) => d.key));
      for (const [key, item] of items) {
        if (!keep.has(key)) { item.line.remove(); item.dot.remove(); item.label.remove(); items.delete(key); }
      }
      for (const data of list) {
        const item = items.get(data.key) ?? create(data.key, data);
        item.data = data;
        fill(item);
      }
      stage.invalidate();
    },
    setReadout(fn) { readout = fn; if (!fn) readoutEl.hidden = true; stage.invalidate(); },
  };
}
