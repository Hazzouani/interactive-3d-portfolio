import * as THREE from 'three';
import { partOf } from '../model/parts.js';

/** Turns pointer input on the canvas into "what is under the pointer":
 *  a body part or a project object (raycasting, 0.03 ms per test, T03.7).
 *  A press counts as a tap only if it moved < 6 px and lasted < 400 ms;
 *  anything else is a drag (rotation), never a selection. */
export function createPicker(stage, getTargets, { onHover, onTap }) {
  const dom = stage.renderer.domElement;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let down = null;

  const pick = (event) => {
    const rect = dom.getBoundingClientRect();
    ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, stage.camera);
    for (const hit of raycaster.intersectObjects(getTargets(), true)) {
      if (!hit.object.visible) continue;
      for (let o = hit.object; o; o = o.parent) if (o.userData?.projectId) return { project: o.userData.projectId };
      const part = partOf(hit.object);
      if (part) return { part };
    }
    return null;
  };

  dom.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    onHover(pick(e));
  });
  dom.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') onHover(null); });
  dom.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  dom.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 400;
    down = null;
    if (moved < 6 && quick) onTap(pick(e), e.pointerType || 'mouse');
  });

  return { pick };
}
