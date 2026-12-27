// Where the pavement is free for somebody of a given width, on both blocks: nothing of S2 (whole meshes) and no raised step of O3 in the way. O4.
// node art/people/lanes.mjs [half width 0.35] [least length 8] [x …]
import { NodeIO } from '@gltf-transform/core';
import { readFileSync } from 'node:fs';
import { BLOCKS, approach } from '../objects/stations.mjs';
const half = Number(process.argv[2] ?? 0.35), least = Number(process.argv[3] ?? 8), xs = process.argv.slice(4).map(Number), io = new NodeIO(), all = new Map(), boxes = [];
for (const { name, block, x, y, at, yaw } of JSON.parse(readFileSync('art/objects/placements.json'))) {
  if (!(block in BLOCKS) || name === 'leaves' || name === 'gutter') continue;
  if (!all.has(name)) all.set(name, (await io.read(`art/objects/${name}.glb`)).getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('POSITION').getArray());
  const m = all.get(name), c = Math.cos(yaw), s = Math.sin(yaw), b = { block, side: Math.sign(x), low: 9, high: 0, front: 999, back: -999 };
  for (let i = 0; i < m.length; i += 3) { const h = y + m[i + 1]; if (h > 2.3) continue; const a = Math.abs(x + c * m[i] + s * m[i + 2]), z = at + s * m[i] - c * m[i + 2]; b.low = Math.min(b.low, a); b.high = Math.max(b.high, a); b.front = Math.min(b.front, z); b.back = Math.max(b.back, z); }
  if (b.high) boxes.push(b);
}
for (const p of approach) boxes.push({ block: p.block, side: p.sign, low: p.x, high: 7.62, front: p.from, back: p.end });
for (const block of Object.keys(BLOCKS)) for (const side of [-1, 1]) for (const x of xs.length ? xs : [5.7, 5.9, 6.1, 6.3, 6.6]) {
  let start = 1; const open = [], close = (at) => { if (at - start >= least) open.push(`${start.toFixed(1)}-${at.toFixed(1)}`); };
  for (const b of boxes.filter((b) => b.block === block && b.side === side && b.high >= x - half && b.low <= x + half).sort((a, b) => a.front - b.front)) { close(b.front - half); start = Math.max(start, b.back + half); }
  close(BLOCKS[block].length - 1); console.log(`${block} ${side < 0 ? 'left ' : 'right'} ${x}: ${open.join('  ')}`);
}
