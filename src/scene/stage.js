import { createRenderer } from './renderer.js';
import { createCamera, fitCamera } from './camera.js';
import { createStudio } from './studio.js';

/** Reads the CSS design tokens the 3D scene needs. */
export function readTokens(el = document.documentElement) {
  const css = getComputedStyle(el);
  const get = (name) => css.getPropertyValue(name).trim();
  return { bg: get('--color-bg'), floor: get('--color-floor'), facet: get('--model-facet-base'), outline: get('--model-outline') };
}

/** Owns renderer, camera and scene. Renders on demand: nothing is drawn unless
 *  something changed (saves battery). Call invalidate() after any change. */
export function createStage(container) {
  const tokens = readTokens();
  const renderer = createRenderer(container);
  const camera = createCamera(1);
  const scene = createStudio(tokens);

  let frameRequested = false;
  const render = () => { frameRequested = false; renderer.render(scene, camera); };
  const invalidate = () => {
    if (!frameRequested) { frameRequested = true; requestAnimationFrame(render); }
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
    renderer, camera, scene, tokens, invalidate,
    dispose() { observer.disconnect(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
