import { param } from './params.js';

/** True when the browser can create a WebGL context (REQ-060). */
export function hasWebGL() {
  if (param('webgl') === 'off') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(window.WebGL2RenderingContext && canvas.getContext('webgl2')) ||
      Boolean(window.WebGLRenderingContext && canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
