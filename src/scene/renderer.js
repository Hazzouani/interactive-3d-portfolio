import * as THREE from 'three';

/** WebGL renderer sized to its container. Pixel ratio is capped at 2 (quality
 *  levels in Phase 5 lower it further on weak devices). */
export function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  container.appendChild(renderer.domElement);
  return renderer;
}
