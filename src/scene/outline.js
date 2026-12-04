import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/** Outline for hovered and selected parts (Design System §5: `--model-outline`,
 *  2–3 px). Technique: an "inverted hull" — a copy of the mesh drawn from the
 *  back, pushed outward by a fixed number of screen pixels — so only a rim
 *  shows around the silhouette. No post-processing pass, exact color on the
 *  white studio, and it costs one extra draw per outlined mesh. */
export function createOutline(stage, { widthPx = 2.5 } = {}) {
  const { width, height } = stage.size;
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      color: { value: new THREE.Color(stage.tokens.outline) },
      width: { value: widthPx * stage.renderer.getPixelRatio() },
      resolution: { value: new THREE.Vector2(width, height) },
    },
    vertexShader: /* glsl */ `
      uniform float width;
      uniform vec2 resolution;
      void main() {
        vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec3 viewNormal = normalize(normalMatrix * normal);
        vec2 dir = (projectionMatrix * vec4(viewNormal, 0.0)).xy;
        float len = length(dir);
        if (len > 1e-5) clip.xy += (dir / len) * width * clip.w * 2.0 / resolution;
        gl_Position = clip;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      void main() {
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  });

  const hulls = new WeakMap();
  const hullOf = (mesh) => {
    let hull = hulls.get(mesh);
    if (!hull) {
      // Smooth normals (shared vertices) so the hull grows without gaps at the facets' corners.
      const g = mesh.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
      const merged = mergeVertices(g, 1e-4);
      merged.computeVertexNormals();
      hull = new THREE.Mesh(merged, material);
      hull.name = `${mesh.name}_outline`;
      hull.userData.isOutline = true;
      hull.raycast = () => {};
      hull.visible = false;
      hull.renderOrder = -1;
      mesh.add(hull);
      hulls.set(mesh, hull);
    }
    return hull;
  };

  // A part made of opening pieces (F-05) gets one hull built from all its closed
  // pieces together, so its outline has no edges along the cuts (a hull per piece
  // showed a thin blue line there). Built while the part is closed; an opened part
  // has no outline (interaction/index.js), so the pieces never move away from it.
  const partHulls = new WeakMap();
  const pieceParent = (mesh) => {
    let piece = false;
    for (let o = mesh.parent; o; o = o.parent) {
      if (o.userData?.panel_order !== undefined) piece = true;
      else if (piece && o.userData?.explode_dist !== undefined) return o;
    }
    return null;
  };
  const partHullOf = (part) => {
    let hull = partHulls.get(part);
    if (!hull) {
      part.updateWorldMatrix(true, true);
      const toPart = part.matrixWorld.clone().invert();
      const pieces = [];
      part.traverse((o) => {
        if (!o.isMesh || o.userData.isOutline || o.userData.innerWall || o.userData.isBone || pieceParent(o) !== part) return;
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
        pieces.push(g.applyMatrix4(toPart.clone().multiply(o.matrixWorld)));
      });
      const merged = mergeVertices(mergeGeometries(pieces), 1e-4);
      merged.computeVertexNormals();
      hull = new THREE.Mesh(merged, material);
      hull.name = `${part.name}_outline`;
      hull.userData.isOutline = true;
      hull.raycast = () => {};
      hull.visible = false;
      hull.renderOrder = -1;
      part.add(hull);
      partHulls.set(part, hull);
    }
    return hull;
  };
  const hullFor = (mesh) => { const part = pieceParent(mesh); return part ? partHullOf(part) : hullOf(mesh); };

  let current = [];
  stage.onResize((w, h) => {
    material.uniforms.resolution.value.set(w * stage.renderer.getPixelRatio(), h * stage.renderer.getPixelRatio());
    material.uniforms.width.value = widthPx * stage.renderer.getPixelRatio();
  });

  return {
    set(meshes) {
      for (const h of current) h.visible = false;
      // A hull is a child of its mesh, so callers that collect "every mesh under
      // the part" also pass the hulls. Outlining those created a hull of the hull
      // on every hover and selection: more memory and draw calls each time (BUG-007).
      // The inner walls of an opening part (F-05) are left out too: each piece's hull
      // bent around its own cut and showed as a blue line over the next piece.
      current = [...new Set(meshes.filter((m) => !m.userData.isOutline && !m.userData.innerWall && !m.userData.isBone).map(hullFor))];
      for (const h of current) h.visible = true;
      stage.invalidate();
    },
    material,
  };
}
