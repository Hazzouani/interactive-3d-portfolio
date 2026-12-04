import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const base = import.meta.env.BASE_URL;
export const MODEL_URLS = Object.freeze({
  body: `${base}models/body.glb`,
  brainDetail: `${base}models/brain-detail.glb`,
  projectObjects: `${base}models/project-objects.glb`,
});

// The models are Meshopt-compressed (`npm run compress`, DEC-065); three.js's
// own decoder unpacks them. Uncompressed files still load as before.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Loads a GLB. onProgress receives 0–1 (the server sends Content-Length for
 *  static files, so progress is real, REQ-054). Rejects with a readable error. */
export function loadModel(url, onProgress = () => {}) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => { onProgress(1); resolve(gltf); },
      (event) => { if (event.lengthComputable && event.total) onProgress(event.loaded / event.total); },
      (error) => reject(new Error(`Could not load ${url}: ${error?.message ?? error}`)),
    );
  });
}
