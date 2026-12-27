// Near and coarse model of a front on one grid: `node art/street/onegrid.mjs cg_28 bs_72`. Owner: O3
// The mirror draws the coarse model in the place of the near one, with the same matrix. So both are packed over the same box; then the game can put them on the
// card as they come, in slices, without unpacking them first, and the near one may arrive after the start. Rooms and lamps of the kit stay out: house.ts furnishes.
import { Accessor, Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { clearNodeTransform, dequantize, flatten, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import fs from 'node:fs';

await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const each = (doc, go) => { for (const n of doc.getRoot().listNodes()) if (n.getMesh()) for (const p of n.getMesh().listPrimitives()) go(p, n); };
// `--in FOLDER`: there instead of public/street, to have a model ready before its light map is baked.
// `--far`: only the coarse file is new and goes onto the grid the near one has already.
const args = process.argv.slice(2), only = args.indexOf('--far'); if (only >= 0) args.splice(only, 1);
const side = args.indexOf('--in'), folder = side < 0 ? 'public/street' : args.splice(side, 2)[1];
for (const name of args) {
  const files = [`${folder}/${name}.glb`, `${folder}/${name}-far.glb`], docs = [];
  for (const f of files) { const d = (await io.read(f)).setLogger(new Logger(Logger.Verbosity.ERROR)); await d.transform(dequantize(), flatten()); for (const n of d.getRoot().listNodes()) if (n.getMesh()) clearNodeTransform(n); docs.push(d); }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], done = docs.slice(only < 0 ? 0 : 1).map((d) => d.getRoot().listMaterials().some((m) => m.getName() === 'grid'));
  if (done.some(Boolean)) { console.log(name, 'is on one grid already'); continue; }
  // With `--far` the box is the one of the near file, which stays as it is.
  if (only >= 0) each(docs[0], (p) => { if (p.getMaterial().getName() !== 'grid') return; const pos = p.getAttribute('POSITION'), a = [0, 0, 0]; for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, a); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[k]); hi[k] = Math.max(hi[k], a[k]); } } });
  if (only >= 0 && !Number.isFinite(lo[0])) throw new Error(`${name}: the near file has no grid`);
  for (const d of only < 0 ? docs : docs.slice(1)) {
    each(d, (p, n) => { if (['room', 'lamp'].includes(p.getMaterial().getName())) { n.getMesh().removePrimitive(p); p.dispose(); } });
    each(d, (p, n) => {
      const pos = p.getAttribute('POSITION'), m = n.getWorldMatrix(), a = [0, 0, 0], uv = p.getAttribute('TEXCOORD_1'), t = [0, 0];
      if (m.some((q, i) => Math.abs(q - (i % 5 ? 0 : 1)) > 1e-6)) throw new Error(`${name}: a node with a matrix of its own`);
      for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, a); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[k]); hi[k] = Math.max(hi[k], a[k]); } }
      // The kit counts the light map from below like Blender, the picture begins with its top row.
      if (uv) for (let i = 0; i < uv.getCount(); i++) { uv.getElement(i, t); uv.setElement(i, [t[0], 1 - t[1]]); }
    });
  }
  for (const [i, d] of docs.entries()) {
    if (only >= 0 && !i) continue;
    // A face without area from corner to corner of the common box, so that both files are cut into the same steps. The game leaves it out.
    const r = d.getRoot(), buffer = r.listBuffers()[0], mark = d.createPrimitive().setMaterial(d.createMaterial('grid'));
    mark.setAttribute('POSITION', d.createAccessor().setType(Accessor.Type.VEC3).setArray(new Float32Array([...lo, ...hi, ...lo])).setBuffer(buffer)).setIndices(d.createAccessor().setType(Accessor.Type.SCALAR).setArray(new Uint16Array([0, 1, 2])).setBuffer(buffer));
    r.listScenes()[0].addChild(d.createNode('grid').setMesh(d.createMesh('grid').addPrimitive(mark)));
    await d.transform(prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizationVolume: 'scene', quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14 }));
    const before = fs.statSync(files[i]).size, bytes = await io.writeBinary(d); fs.writeFileSync(`${files[i]}.new`, bytes); fs.renameSync(`${files[i]}.new`, files[i]);
    let n = 0; each(d, (p) => { n += p.getIndices().getCount() / 3; });
    console.log(files[i], n, 'triangles', before, '->', bytes.byteLength, 'bytes, scale', r.listNodes().map((q) => q.getScale()[0].toFixed(6)).join(' '));
  }
}
