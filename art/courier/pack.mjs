// Fewer triangles where nobody misses them, small numbers, meshopt. O4. node art/courier/pack.mjs <in.glb> <out.glb> [coarse]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { prune, quantize, reorder, simplifyPrimitive, dedup } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import fs from 'node:fs';
const [from, to, coarse] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
// Share of the triangles kept, and how far the surface may move, metres. Jacket and trousers stay as they were draped.
const KEEP = { hide: [.33, .0005], metal: [.55, .00035], engine: [.5, .0004], film: [.11, .003], rubber: [.55, .0003], webbing: [.60, .0003], helmet: [.8, .0001], visor: [.5, .0001] };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(from); let total = 0; const said = {};
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const [ratio, error] = coarse ? [.05, .012] : (KEEP[mesh.getName()] ?? [1, 0]);
  const x = p.getAttribute('POSITION'), size = Math.max(...x.getMaxNormalized([]).map((v, i) => v - x.getMinNormalized([])[i]));
  if (coarse) { // Across seams, and whole small pieces (bolts, stitches) may go, and the blends: this one is only mirrored and seen from far.
    for (const t of p.listTargets()) p.removeTarget(t);
    mesh.setWeights([]);
    const i = p.getIndices(), [less] = MeshoptSimplifier.simplify(new Uint32Array(i.getArray()), new Float32Array(x.getArray()), 3, Math.floor((i.getCount() * ratio) / 3) * 3, error / size, ['Permissive', 'Prune']); i.setArray(less);
  } else if (ratio < 1) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio, error: error / size, lockBorder: false });
  // Blends move by less than a metre: 16 bits are 0.03 mm.
  for (const t of p.listTargets()) for (const [name, type, max] of [['POSITION', Int16Array, 32767], ['NORMAL', Int8Array, 127]]) { const a = t.getAttribute(name), f = a.getArray(); a.setArray(type.from(f, (v) => Math.round(Math.max(-1, Math.min(1, v)) * max))).setNormalized(true); }
  // Floats with empty last bits: 0.06 mm is enough, and they pack to two thirds. Real 16 bits would give every mesh a skeleton of its own.
  const place = p.getAttribute('POSITION'); // simplifying made a new one
  place.setArray(Float32Array.from(place.getArray(), (v) => Math.round(v * 16384) / 16384));
  // Cloth has its own relief on top: 8 bits of direction are enough there.
  if (/jacket|trousers|film/.test(mesh.getName())) { const a = p.getAttribute('NORMAL'), f = a.getArray(), o = new Int8Array(f.length); for (let i = 0; i < f.length; i += 3) { const l = Math.hypot(f[i], f[i + 1], f[i + 2]) || 1; for (let k = 0; k < 3; k++) o[i + k] = Math.round((f[i + k] / l) * 127); } a.setArray(o).setNormalized(true); }
  const n = p.getIndices().getCount() / 3; total += n; said[mesh.getName()] = n;
}
doc.createExtension(KHRMeshQuantization).setRequired(true);
await doc.transform(prune({ keepAttributes: true }), dedup(), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(NORMAL|TANGENT|TEXCOORD|COLOR|WEIGHTS|JOINTS)(_\d+)?$/, patternTargets: /^$/, quantizeNormal: 10, quantizeColor: 16, quantizeTexcoord: 16 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(to, doc); console.log(JSON.stringify(said), total, 'triangles', (fs.statSync(to).size / 1e6).toFixed(2), 'MB');
