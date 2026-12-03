import * as THREE from 'three';

/** Gives the model its look (Design System §5). The colors come from the CSS
 *  tokens, so the model file's own material color doesn't matter. */
/** How see-through the head is: 1 = solid. */
export const SHELL_OPACITY = 0.88;

export function applyMaterials(registry, { tokens, quality }) {
  const facet = new THREE.MeshStandardMaterial({
    name: 'facet', color: tokens.facet, roughness: 0.75, metalness: 0, flatShading: true,
  });
  // The head: the same dark facets as the body, just a little see-through, so the
  // brain shows faintly inside before the hatch opens (DEC-050; it replaced the
  // clear glass head, which turned Hicham's face into lines).
  const shell = new THREE.MeshStandardMaterial({
    name: 'shell', color: tokens.facet, roughness: 0.75, metalness: 0, flatShading: true,
    transparent: true, opacity: SHELL_OPACITY,
  });
  const shellMeshes = new Set();
  for (const s of registry.shell) s.traverse((o) => o.isMesh && shellMeshes.add(o));

  registry.root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = shellMeshes.has(o) ? shell : facet;
    if (shellMeshes.has(o)) o.renderOrder = 2; // after the brain inside it
    o.castShadow = quality.shadows;
  });
  return { facet, shell };
}
