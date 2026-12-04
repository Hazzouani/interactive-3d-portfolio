import * as THREE from 'three';

/** The dashed assembly line from a part's socket to the slid-out part, with
 *  measurement ticks, plus a faint "ghost" of the part in its socket
 *  (Design System §6). Decoration only: never a click target. The ghost is a
 *  see-through copy of the part: on Hicham's detailed model, dashed edges
 *  broke up into scattered dots (DEC-050). */
export function createAssembly(stage, registry) {
  const { scene, tokens } = stage;
  const lineMaterial = new THREE.LineDashedMaterial({ color: tokens.accent ?? tokens.outline, dashSize: 0.014, gapSize: 0.01 });
  const tickMaterial = new THREE.LineBasicMaterial({ color: tokens.accent ?? tokens.outline });
  const ghostMaterial = new THREE.MeshBasicMaterial({ color: tokens.lineControl, transparent: true, opacity: 0.22, depthWrite: false });

  const group = new THREE.Group();
  group.name = 'assembly';
  scene.add(group);
  let active = null;
  const noRaycast = (o) => { o.raycast = () => {}; return o; };

  // Fixed-size buffers, written in place every frame. Calling setFromPoints()
  // with more points than the buffer holds is ignored by three.js, which left
  // the ticks empty and flooded the console (BUG-006).
  const MAX_TICK_POINTS = 128;
  const buffer = (points) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setDrawRange(0, 0);
    return geometry;
  };
  const write = (geometry, points) => {
    const position = geometry.attributes.position;
    const count = Math.min(points.length, position.count);
    for (let i = 0; i < count; i++) position.setXYZ(i, points[i].x, points[i].y, points[i].z);
    position.needsUpdate = true;
    geometry.setDrawRange(0, count);
  };

  const ghostOf = (part) => {
    const ghost = new THREE.Group();
    part.object.updateMatrixWorld(true);
    const inverse = part.object.matrixWorld.clone().invert();
    part.object.traverse((o) => {
      if (!o.isMesh || o.userData.isOutline) return; // the outline hulls are copies of the part's meshes (BUG-007)
      if (o.userData.innerWall || o.userData.isBone) return; // inner walls and bones stay out of the see-through ghost (F-05)
      // Shares the part's geometry, so it costs no memory (and must not be disposed).
      const copy = noRaycast(new THREE.Mesh(o.geometry, ghostMaterial));
      copy.applyMatrix4(inverse.clone().multiply(o.matrixWorld));
      ghost.add(copy);
    });
    ghost.position.copy(part.rest.position);
    ghost.quaternion.copy(part.rest.quaternion);
    ghost.scale.copy(part.rest.scale);
    part.object.parent.add(ghost);
    return ghost;
  };

  const update = () => {
    if (!active) return;
    const { part, line, ticks } = active;
    const from = part.object.parent.localToWorld(part.rest.position.clone());
    const to = part.object.getWorldPosition(new THREE.Vector3());
    write(line.geometry, [from, to]);
    line.computeLineDistances();
    const dir = to.clone().sub(from);
    const length = dir.length();
    const side = dir.clone().cross(stage.camera.getWorldDirection(new THREE.Vector3())).normalize().multiplyScalar(0.007);
    const points = [];
    for (let d = 0.03; d < length - 0.01; d += 0.03) {
      const p = from.clone().addScaledVector(dir, d / length);
      points.push(p.clone().add(side), p.clone().sub(side));
    }
    write(ticks.geometry, points);
    active.midpoint = from.clone().lerp(to, 0.5);
    active.mm = Math.round(length * 1000);
  };

  stage.onFrame(update);

  return {
    show(id) {
      if (active?.part.id === id) return;
      this.hide();
      const part = registry.parts.get(id);
      if (!part || id === 'brain' || id === 'torso') return;
      const line = noRaycast(new THREE.Line(buffer(2), lineMaterial));
      const ticks = noRaycast(new THREE.LineSegments(buffer(MAX_TICK_POINTS), tickMaterial));
      line.frustumCulled = false; // the buffers are rewritten every frame, so skip bounding volumes
      ticks.frustumCulled = false;
      group.add(line, ticks);
      active = { part, line, ticks, ghost: ghostOf(part), midpoint: null, mm: 0 };
      update();
    },
    hide() {
      if (!active) return;
      active.line.geometry.dispose(); active.ticks.geometry.dispose();
      group.remove(active.line, active.ticks);
      active.ghost.removeFromParent();
      active = null;
    },
    /** For the readout label: where the middle of the line is and how long it is. */
    readout: () => (active && active.mm > 5 ? { position: active.midpoint, mm: active.mm } : null),
  };
}
