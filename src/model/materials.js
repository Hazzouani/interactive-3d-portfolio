import * as THREE from 'three';

/** How see-through the head is: 1 = solid. */
export const SHELL_OPACITY = 0.88;

/** The model file marks its color regions with these material names (DEC-056);
 *  the colors themselves are CSS tokens. `serial_text` is the lettering on the
 *  serial plate (REQ-070). Anything else (hair, shoes, the brain, the plate
 *  itself) is the dark facet. */
const REGIONS = { hicham_skin: 'skin', hicham_shirt: 'shirt', hicham_pants: 'pants', serial_text: 'serialText' };

/** Gives the model its look (Design System §5). The colors come from the CSS
 *  tokens; the model file only names the regions (its own colors don't matter). */
export function applyMaterials(registry, { tokens, quality }) {
  const make = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, flatShading: true, ...extra });
  const facet = make(tokens.facet, { name: 'facet' });
  // The head: the same colors, just a little see-through, so the brain shows
  // faintly inside before the hatch opens (DEC-050).
  const shell = make(tokens.facet, { name: 'shell', transparent: true, opacity: SHELL_OPACITY });
  const cache = new Map();
  const regionMaterial = (name, isShell) => {
    const token = REGIONS[name];
    if (!token || !tokens[token]) return isShell ? shell : facet;
    const key = `${token}:${isShell}`;
    // Skin stays solid even on the head: a see-through face showed the brain as a smudge.
    const seeThrough = isShell && token !== 'skin';
    if (!cache.has(key)) cache.set(key, make(tokens[token], { name: token, ...(seeThrough ? { transparent: true, opacity: SHELL_OPACITY } : {}) }));
    return cache.get(key);
  };
  const shellMeshes = new Set();
  for (const s of registry.shell) s.traverse((o) => o.isMesh && shellMeshes.add(o));

  registry.root.traverse((o) => {
    if (!o.isMesh) return;
    // The inner walls of the opening halves (F-05) are the dark facet too, but the
    // outline and the ghost leave them out: their outline showed as a line along the cut.
    if (o.material?.name === 'shell_inner') o.userData.innerWall = true;
    const isShell = shellMeshes.has(o);
    o.material = regionMaterial(o.material?.name, isShell);
    if (isShell) o.renderOrder = 2; // after the brain inside it
    o.castShadow = quality.shadows;
  });
  return { facet, shell };
}
