import * as THREE from 'three';

/** Contact shadow under the figure (Design System §5).
 *  High quality: a real shadow map from the key light.
 *  Low quality: a soft round "blob" texture (no shadow map, much cheaper).
 *  Returns { toBlob() }: switches a high-quality shadow to the blob later, when
 *  the device turns out to be slow (T11.4); does nothing if it is a blob already. */
export function addContactShadow({ scene, renderer, keyLight }, model, quality) {
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  const addBlob = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(11,13,18,0.22)');
    g.addColorStop(1, 'rgba(11,13,18,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const blob = new THREE.Mesh(
      new THREE.PlaneGeometry(size.x * 1.3 + 0.2, size.z * 1.3 + 0.35),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, toneMapped: false }),
    );
    blob.name = 'blobShadow';
    blob.rotation.x = -Math.PI / 2;
    blob.position.set(center.x, 0.002, center.z);
    blob.raycast = () => {};
    scene.add(blob);
    return blob;
  };

  if (quality.shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.radius = 6;
    keyLight.shadow.bias = -0.0005;
    const cam = keyLight.shadow.camera;
    const r = Math.max(size.x, size.z, size.y * 0.6);
    Object.assign(cam, { left: -r, right: r, top: r, bottom: -r, near: 0.5, far: 12 });
    cam.updateProjectionMatrix();
    keyLight.target.position.copy(center);
    scene.add(keyLight.target);

    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShadowMaterial({ opacity: 0.14 }));
    catcher.name = 'shadowCatcher';
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.y = 0.002;
    catcher.receiveShadow = true;
    catcher.raycast = () => {};
    scene.add(catcher);

    let switched = false;
    return {
      toBlob() {
        if (switched) return;
        switched = true;
        renderer.shadowMap.enabled = false;
        keyLight.castShadow = false;
        keyLight.shadow.map?.dispose();
        keyLight.shadow.map = null;
        catcher.removeFromParent();
        catcher.geometry.dispose();
        catcher.material.dispose();
        // Materials compiled with shadows must be rebuilt without them.
        scene.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = false;
          for (const m of [o.material].flat()) if (m) m.needsUpdate = true;
        });
        addBlob();
      },
    };
  }

  addBlob();
  return { toBlob() {} };
}
