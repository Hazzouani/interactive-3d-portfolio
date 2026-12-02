import { createRenderer } from './renderer.js';
import { createCamera, fitCamera } from './camera.js';
import { createStudio } from './studio.js';

/** Reads the CSS design tokens the 3D scene needs. */
export function readTokens(el = document.documentElement) {
  const css = getComputedStyle(el);
  const get = (name) => css.getPropertyValue(name).trim();
  return {
    bg: get('--color-bg'), floor: get('--color-floor'), facet: get('--model-facet-base'),
    glassEdge: get('--model-glass-edge'), outline: get('--model-outline'),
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
      renderer.render(scene, camera);
      renderer.getContext().finish();
      const ms = performance.now() - t0;
      for (const fn of gpuListeners) fn(ms);
    } else {
      renderer.render(scene, camera);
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
    invalidate();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  return {
    renderer, camera, scene, keyLight, tokens, quality, invalidate,
    addUpdater(fn) { updaters.add(fn); invalidate(); },
    removeUpdater(fn) { updaters.delete(fn); },
    onFrame(fn) { frameListeners.add(fn); },
    onGpuSample(fn) { gpuListeners.add(fn); return () => gpuListeners.delete(fn); },
    setPixelRatio(ratio) { renderer.setPixelRatio(ratio); resize(); },
    dispose() { observer.disconnect(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
