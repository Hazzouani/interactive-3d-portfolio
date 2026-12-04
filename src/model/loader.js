import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const base = import.meta.env.BASE_URL;
export const MODEL_URLS = Object.freeze({
  body: `${base}models/body.glb`,
  brainDetail: `${base}models/brain-detail.glb`,
  projectObjects: `${base}models/project-objects.glb`,
  skeleton: `${base}models/skeleton.glb`, // F-05: loaded after the visitor is in
});

/** File sizes of public/models/*.glb in bytes, measured at build time
 *  (vite.config.js). Vercel sends the models Brotli-compressed without a
 *  Content-Length, so the loader needs these for real progress (REQ-054). */
export const MODEL_SIZES = Object.freeze(typeof __MODEL_SIZES__ === 'object' ? __MODEL_SIZES__ : {});

// The models are Meshopt-compressed (`npm run compress`, DEC-065); three.js's
// own decoder unpacks them. Uncompressed files still load as before.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/**
 * Download progress 0–1 from a progress event: the server's size if it sends
 * one, otherwise the size known at build time. The browser counts decoded
 * bytes, so the uncompressed file size is the right total.
 * @param {{ lengthComputable: boolean, loaded: number, total: number }} event
 * @param {number | undefined} knownSize
 * @returns {number | undefined} undefined when no size is known
 */
export function progressOf(event, knownSize) {
  const total = event.lengthComputable && event.total ? event.total : knownSize;
  return total ? Math.min(1, event.loaded / total) : undefined;
}

/** Loads a GLB. onProgress receives 0–1 (REQ-054). Rejects with a readable error.
 * @param {string} url
 * @param {(progress: number) => void} [onProgress]
 * @returns {Promise<import('three/addons/loaders/GLTFLoader.js').GLTF>}
 */
export function loadModel(url, onProgress = () => {}) {
  const knownSize = MODEL_SIZES[url.split('/').pop()];
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => { onProgress(1); resolve(gltf); },
      (event) => { const p = progressOf(event, knownSize); if (p !== undefined) onProgress(p); },
      (error) => reject(new Error(`Could not load ${url}: ${error?.message ?? error}`)),
    );
  });
}
