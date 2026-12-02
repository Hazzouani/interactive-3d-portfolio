import * as THREE from 'three';

/** WebGL renderer sized to its container. The pixel ratio is capped by the
 *  quality level (2 on capable devices, 1 on weak ones). */
export function createRenderer(container, quality) {
  const renderer = new THREE.WebGLRenderer({ antialias: quality.name === 'high', powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.maxPixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // No tone mapping: the studio colors must match the design tokens exactly,
  // with or without the outline pass (which would tone-map the background).
  renderer.toneMapping = THREE.NoToneMapping;
  container.appendChild(renderer.domElement);
  return renderer;
}
