// Triangles of the houses, fine and coarse, by material, and what stands in each house: node art/street/count.mjs. Owner: O3
import fs from 'node:fs';
import path from 'node:path'; import { rolldown } from 'rolldown';
fs.mkdirSync('out/O3/build', { recursive: true });
fs.writeFileSync('out/O3/build/count.ts', "export * from '../../../src/world/street/house'; export * from '../../../src/world/street/rooms'; export * from '../../../src/world/street/windows'; export * from '../../../src/world/street/survey'; export * from '../../../src/world/street/layout';");
const b = await rolldown({ input: 'out/O3/build/count.ts', platform: 'node', logLevel: 'silent' }); await b.write({ file: 'out/O3/build/count.mjs', format: 'esm' });
const { houses, farEnd, furnish, BLOCKS, usesOf, bayEdges, layoutOf } = await import('file://' + path.resolve('out/O3/build/count.mjs').replaceAll('\\', '/'));
const file = fs.readFileSync('public/street/rooms.bin'), data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const show = (n, h) => { let all = 0; const t = [...h.sheets].map(([k, s]) => { const c = s.numbers().index.length / 3; all += c; return `${k} ${c}`; }); const g = furnish(data, h.rooms, h.blinds, h.coarse); if (g) { all += g.index.count / 3; t.push(`rooms ${g.index.count / 3}`); } console.log(n, all, t.join(', '), `rooms ${h.rooms.length}, blinds ${h.blinds.length}`); };
const own = new Set(['28-30', '72-76']), t = Date.now(); for (const id of ['canalGrand', 'broomeSpring']) { show(id, houses(id, own)); show(id + ' coarse', houses(id, own, true)); } show('far', farEnd(17)); console.log('ms', Date.now() - t);
if (process.argv.includes('--plan')) for (const lot of BLOCKS.canalGrand.lots) { const e = bayEdges(lot); console.log(lot.side, lot.id, lot.at, usesOf(lot, 0).map((u) => `${(lot.at + e[u.first][0]).toFixed(1)}-${(lot.at + e[u.last][1]).toFixed(1)} ${u.what}`).join(' | '), ' UP ', lot.storeys.slice(1).map((_, s) => usesOf(lot, s + 1).filter((u) => u.what !== 'dark').map((u) => u.what).join('+') || '-').join(' / ')); }
if (process.argv.includes('--plan')) for (const [id, l] of Object.entries(layoutOf().blocks)) console.log(id, 'hatches', l.hatches.map((h) => `${h.side[0]}${h.at.toFixed(1)}/${h.y.toFixed(1)}`).join(' '));
