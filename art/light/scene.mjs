// The street as it stands in the game, for the bake: runs O3's own code with a stand-in context, so nothing has to be handed over. No card, no browser.
//   node art/light/scene.mjs out/O2/bake/loop          writes loop.json and loop.bin: canalGrand, grand, broomeSpring, spring, and what stands before and after
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { createServer } from 'vite';

globalThis.ProgressEvent ??= class { constructor(type, more) { Object.assign(this, { type }, more); } };
globalThis.self ??= globalThis;
const root = path.resolve(import.meta.dirname, '../..'), to = path.resolve(process.argv[2] ?? 'out/O2/bake/loop');
const vite = await createServer({ root, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const T = await vite.ssrLoadModule('three');
const { GLTFLoader } = await vite.ssrLoadModule('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await vite.ssrLoadModule('three/addons/libs/meshopt_decoder.module.js');
const { create } = await vite.ssrLoadModule('/src/world/street/index.ts');
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const gltf = (url) => { const b = fs.readFileSync(path.join(root, 'public', url)); return loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); };
const plain = () => new T.Texture();
const ctx = {
  world: new T.Group(), pieces: [],
  assets: { gltf, texture: async (url) => Object.assign(plain(), { name: path.basename(url).replace(/\..*$/, '') }), buffer: async (url) => { const f = path.join(root, 'public', url); if (!fs.existsSync(f)) return new ArrayBuffer(1 << 23); const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }, json: async (url) => JSON.parse(fs.readFileSync(path.join(root, 'public', url), 'utf8')) },
  materials: { get: (q) => { const m = new T.MeshBasicMaterial(); m.userData.ask = q; m.name = q.key; return m; } },
  light: { kit: { lightMaps: async () => ({ sky: plain(), lamps: plain() }), noMirrorLayer: 11, lateLayer: 12 } },
  events: { on() {} }, layout: null, random: () => () => 0.5, quality: 'high',
};
const street = create();
await street.init(ctx);
const { blocks, crossings } = street.layout, order = [['canalGrand', blocks.canalGrand.length], ['grand', crossings.grand.length], ['broomeSpring', blocks.broomeSpring.length], ['spring', crossings.spring.length]];
const long = order.reduce((s, [, l]) => s + l, 0), out = [], parts = [];
let bytes = 0;
const keep = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), at = bytes; parts.push(b); bytes += b.length; return [at, a.length]; };
const linear = (hex) => new THREE.Color(hex ?? 0xffffff).toArray();
const v = new T.Vector3();
let id = 0, begin = 0;
const seen = {};
for (const [name, length] of order) {
  const piece = { id: ++id, [name in blocks ? 'block' : 'crossing']: name, length, startDistance: begin, entry: new T.Matrix4().setPosition(0, 0, -begin) };
  const g = await street.prepare(piece);
  g.updateMatrixWorld(true);
  g.traverse((o) => {
    if (!o.isMesh) return;
    for (let p = o; p; p = p.parent) if (/ far$/.test(p.name)) return;
    const q = o.material.userData.ask, geo = o.geometry, pos = geo.getAttribute('position'), n = pos.count, col = geo.getAttribute('color'), uv = geo.getAttribute('uv'), uv1 = geo.getAttribute('uv1');
    const P = new Float32Array(n * 3), C = new Float32Array(n * 3).fill(1), tint = linear(q.params?.color), glow = q.params?.nits, picture = q.maps?.emissive;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); P.set([v.x, begin - v.z, v.y], i * 3); }  // x right, y ahead, z up
    if (picture?.image?.data) { // a room: paint and light lie in a picture, one spot for every corner
      const { data, width, height } = picture.image, h = T.DataUtils.fromHalfFloat, half = data instanceof Uint16Array;
      for (let i = 0; i < n; i++) {
        const x = Math.max(0, Math.min(width - 1, uv.getX(i) * width - 0.5)), y = Math.max(0, Math.min(height - 1, uv.getY(i) * height - 0.5)), x0 = Math.round(x), y0 = Math.floor(y), y1 = Math.min(height - 1, y0 + 1), f = y - y0;
        for (let k = 0; k < 3; k++) { const a = data[4 * (y0 * width + x0) + k], b = data[4 * (y1 * width + x0) + k]; C[i * 3 + k] = half ? h(a) * (1 - f) + h(b) * f : (a * (1 - f) + b * f) / 255; }
      }
    } else for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) C[i * 3 + k] = (glow === undefined && col ? col.getComponent(i, k) : 1) * tint[k];
    const index = geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
    const sheet = picture && !picture.image?.data ? picture.name : undefined; // a finished room: its light lies in one of O3's two pictures
    const one = { piece: name, name: o.name, key: q.key, id: q.id, kelvin: q.params?.kelvin, nits: glow, painted: q.params?.color !== undefined, room: Boolean(picture), sheet, p: keep(P), c: keep(C), i: keep(index) };
    if (sheet) { const U = new Float32Array(n * 2); for (let i = 0; i < n; i++) U.set([uv.getX(i), 1 - uv.getY(i)], i * 2); one.u = keep(U); }
    if (q.baked && uv1) { const L = new Float32Array(n * 2); for (let i = 0; i < n; i++) L.set([uv1.getX(i), 1 - uv1.getY(i)], i * 2); one.l = keep(L); one.atlas = q.key.replace(/^street\./, '').split('.')[0]; }
    out.push(one);
    const s = (seen[q.key] ??= { id: q.id, meshes: 0, tris: 0, nits: glow }); s.meshes++; s.tris += index.length / 3;
  });
  begin += length;
}
// Lamps, cars and other things that stand fast, as S2 and S3 placed them: crude shapes are enough to throw a shadow.
const things = [], lamps = [];
for (const who of ['objects', 'machines']) {
  const places = JSON.parse(fs.readFileSync(path.join(root, `src/world/${who}/placements.json`), 'utf8')), shapes = JSON.parse(fs.readFileSync(path.join(root, `src/world/${who}/solids.json`), 'utf8'));
  for (const p of places) {
    const at = order.slice(0, order.findIndex(([n]) => n === p.block)).reduce((s, [, l]) => s + l, 0), c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    if (p.lamp) { const [x, y, z] = p.lamp.offset, { candela, nits, kelvin } = p.lamp; lamps.push([p.x + c * x + s * z, at + p.at - (-s * x + c * z), p.y + y, candela, kelvin, Math.sqrt(candela / nits / Math.PI)]); }
    for (const b of shapes[p.name] ?? []) if (b.kind === 'box') things.push({ at: [p.x, at + p.at, p.y], yaw: p.yaw, a: b.a, b: b.b, turn: b.turn ?? [0, 0, 0, 1] });
  }
}
fs.mkdirSync(path.dirname(to), { recursive: true });
fs.writeFileSync(`${to}.bin`, Buffer.concat(parts));
fs.writeFileSync(`${to}.json`, JSON.stringify({ long, order, front: blocks.canalGrand.fronts.right, meshes: out, lamps, things, made: new Date().toISOString() }));
console.log(order.map(([n, l]) => `${n} ${l}`).join(', '), `long ${long.toFixed(2)} m, ${(bytes / 1048576).toFixed(0)} MB, ${out.length} meshes, ${lamps.length} lamps, ${things.length} boxes of things`);
console.table(seen);
await vite.close();
process.exit(0);
