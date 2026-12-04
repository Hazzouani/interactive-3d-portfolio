// Compresses the 3D models for the web (Phase 11, DEC-065).
//   npm run compress            models-src/*.glb → public/models/*.glb
//   node scripts/compress-models.mjs <in.glb> <out.glb>
//
// Meshopt compression (EXT_meshopt_compression) with compact normals and UVs,
// and textures re-encoded as WebP. POSITION stays a normal float on purpose:
// quantizing it would move and scale the part nodes, and the site uses those
// nodes as the parts' pivots (explode, head panels, brain swap).
// The site decodes these files with three.js's own MeshoptDecoder.
import { readdir, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { reorder, quantize, textureCompress, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const NOT_POSITION = /^(NORMAL|TANGENT|TEXCOORD|COLOR)(_\d+)?$/;

/**
 * Compresses one GLB file.
 * @param {string} input path of the source GLB
 * @param {string} output path to write
 * @returns {Promise<{ before: number, after: number }>} sizes in bytes
 */
export async function compressModel(input, output) {
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(input);
  await doc.transform(
    dedup(),
    prune({ keepExtras: true }),
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
    quantize({ pattern: NOT_POSITION, patternTargets: NOT_POSITION, quantizeNormal: 8, quantizeTexcoord: 12 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 85 }),
  );
  // 8-bit normals and 16-bit UVs are only valid glTF with this extension declared.
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(output, doc);
  return { before: (await stat(input)).size, after: (await stat(output)).size };
}

const [, , inArg, outArg] = process.argv;
const jobs = inArg && outArg
  ? [[inArg, outArg]]
  : (await readdir('models-src')).filter((f) => f.endsWith('.glb')).map((f) => [path.join('models-src', f), path.join('public/models', f)]);
await mkdir('public/models', { recursive: true });
for (const [input, output] of jobs) {
  const { before, after } = await compressModel(input, output);
  console.log(`${path.basename(input)}: ${(before / 1024).toFixed(0)} KB → ${(after / 1024).toFixed(0)} KB`);
}
