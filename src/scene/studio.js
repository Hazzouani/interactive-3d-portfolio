import * as THREE from 'three';

/** The white studio (Design System §5): background, lights, and a round floor
 *  that fades into the background. Colors come from the CSS tokens. */
export function createStudio(tokens) {
  // Returns the scene plus the key light (the shadow caster in high quality).
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(tokens.bg);

  scene.add(new THREE.HemisphereLight(0xffffff, new THREE.Color(tokens.floor), 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.4); // top-left key
  key.position.set(-2, 7, 3);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.6); // soft front fill
  fill.position.set(0.5, 1.5, 5);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 1.4); // back-right rim catches the dark facets' edges
  rim.position.set(3, 3, -4);
  scene.add(rim);

  scene.add(createFloor(tokens));
  return { scene, keyLight: key };
}

function createFloor(tokens) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, tokens.floor);
  gradient.addColorStop(0.55, tokens.floor);
  gradient.addColorStop(1, tokens.bg);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(1.6, 64),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  floor.name = 'floor';
  floor.raycast = () => {}; // the floor is never a click target
  floor.rotation.x = -Math.PI / 2;
  return floor;
}
