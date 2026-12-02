import * as THREE from 'three';

/** Gives the model its look (Design System §5). The colors come from the CSS
 *  tokens, so the model file's own material color doesn't matter. */
export function applyMaterials(registry, { tokens, quality }) {
  const facet = new THREE.MeshStandardMaterial({
    name: 'facet', color: tokens.facet, roughness: 0.75, metalness: 0, flatShading: true,
  });
  const glass = new THREE.MeshStandardMaterial({
    name: 'glass', color: '#ffffff', transparent: true, opacity: 0.06, roughness: 0.1, metalness: 0,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const edgeMaterial = new THREE.LineBasicMaterial({ color: tokens.glassEdge, transparent: true, opacity: 0.9 });
  const shellMeshes = new Set();
  for (const s of registry.shell) s.traverse((o) => o.isMesh && shellMeshes.add(o));

  registry.root.traverse((o) => {
    if (!o.isMesh) return;
    if (shellMeshes.has(o)) {
      o.material = glass;
      o.renderOrder = 2;
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 20), edgeMaterial);
      edges.name = `${o.name}_edges`;
      edges.raycast = () => {}; // edges are decoration, never a click target
      o.add(edges);
    } else {
      o.material = facet;
      o.castShadow = quality.shadows;
    }
  });
  return { facet, glass };
}
