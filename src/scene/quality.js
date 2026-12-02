/** Quality levels (REQ-053, DEC-015). Same look, lower fidelity on weak devices. */
export const QUALITY = Object.freeze({
  high: { name: 'high', maxPixelRatio: 2, shadows: true },
  low: { name: 'low', maxPixelRatio: 1, shadows: false },
});

const WEAK_GPU = /swiftshader|llvmpipe|software|mali-[4t]|adreno \(tm\) [2-5]\d\d|powervr|intel.*hd graphics [2-5]\d{3}/i;

/** Pure decision function, so it can be unit-tested.
 *  env: { override, gpu, memory, cores } — all optional. Returns { level, reason }. */
export function pickQuality({ override, gpu = '', memory, cores } = {}) {
  if (override === 'low' || override === 'high') return { level: QUALITY[override], reason: 'url override' };
  if (WEAK_GPU.test(gpu)) return { level: QUALITY.low, reason: `weak or software GPU (${gpu})` };
  if (typeof memory === 'number' && memory <= 2) return { level: QUALITY.low, reason: `low device memory (${memory} GB)` };
  if (typeof cores === 'number' && cores <= 2) return { level: QUALITY.low, reason: `few CPU cores (${cores})` };
  return { level: QUALITY.high, reason: 'capable device' };
}

/** Reads the environment from the browser (GPU name when the browser exposes it). */
export function readEnvironment(override) {
  let gpu = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    if (info) gpu = gl.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* GPU name unavailable */ }
  return { override, gpu, memory: navigator.deviceMemory, cores: navigator.hardwareConcurrency };
}

/** Watches the real GPU cost of frames while the scene animates (sampled by the
 *  stage). If the median of `samples` measurements is above `limitMs` (the
 *  device can't hold ~60 fps), calls onSlow(median) once and stops listening. */
export function watchPerformance(stage, onSlow, { samples = 6, limitMs = 16 } = {}) {
  const times = [];
  const stop = stage.onGpuSample((ms) => {
    times.push(ms);
    if (times.length < samples) return;
    const median = [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)];
    stop();
    if (median > limitMs) onSlow(median);
  });
}
