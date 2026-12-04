import { createRenderer } from './renderer.js';
import { createCamera, fitCamera } from './camera.js';
import { createStudio } from './studio.js';

/** Reads the CSS design tokens the 3D scene needs. */
export function readTokens(el = document.documentElement) {
  const css = getComputedStyle(el);
  const get = (name) => css.getPropertyValue(name).trim();
  return {
    bg: get('--color-bg'), floor: get('--color-floor'), facet: get('--model-facet-base'),
    skin: get('--model-skin'), shirt: get('--model-shirt'), pants: get('--model-pants'),
    serialText: get('--model-serial-text'), bone: get('--model-bone'),
    glassEdge: get('--model-glass-edge'), outline: get('--model-outline'),
    accent: get('--color-accent'), lineControl: get('--color-line-control'),
  };
}

/** Owns renderer, camera and scene, and the frame loop.
 *  Render on demand: a frame is drawn only after invalidate(), or while an
 *  "updater" (animation, camera damping) returns true. */
export function createStage(container, quality) {
  const tokens = readTokens();
  const renderer = createRenderer(container, quality);
  const camera = createCamera(1);
  const { scene, keyLight } = createStudio(tokens);

  const updaters = new Set();
  const frameListeners = new Set();
  const resizeListeners = new Set();
  let draw = () => renderer.render(scene, camera);
  const gpuListeners = new Set();
  let frameRequested = false;
  let last = 0;
  let frameCount = 0;

  const frame = (now) => {
    frameRequested = false;
    const dt = last ? now - last : 16;
    last = now;
    let keepGoing = false;
    for (const fn of [...updaters]) if (fn(dt)) keepGoing = true;
    // Every 10th frame, while someone listens, time the full GPU cost of the frame
    // (render + gl.finish). Unlike frame intervals, this isn't fooled by browsers
    // that cap the frame rate (low-power mode, hidden panes).
    if (gpuListeners.size && ++frameCount % 10 === 0 && !document.hidden) {
      const t0 = performance.now();
      draw();
      renderer.getContext().finish();
      const ms = performance.now() - t0;
      for (const fn of gpuListeners) fn(ms);
    } else {
      draw();
    }
    for (const fn of frameListeners) fn(dt);
    if (keepGoing) invalidate(); else last = 0;
  };
  const invalidate = () => {
    if (!frameRequested) { frameRequested = true; requestAnimationFrame(frame); }
  };

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = container;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    fitCamera(camera, w, h);
    for (const fn of resizeListeners) fn(w, h);
    invalidate();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  return {
    renderer, camera, scene, keyLight, tokens, quality, invalidate,
    addUpdater(fn) { updaters.add(fn); invalidate(); },
    removeUpdater(fn) { updaters.delete(fn); },
    onFrame(fn) { frameListeners.add(fn); return () => frameListeners.delete(fn); },
    onResize(fn) { resizeListeners.add(fn); fn(container.clientWidth, container.clientHeight); },
    setRenderFunction(fn) { draw = fn; invalidate(); },
    get size() { return { width: container.clientWidth, height: container.clientHeight }; },
    onGpuSample(fn) { gpuListeners.add(fn); return () => gpuListeners.delete(fn); },
    setPixelRatio(ratio) { renderer.setPixelRatio(ratio); resize(); },
    dispose() { observer.disconnect(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
