// The plain houses of a block as numbers for Blender: node art/street/export.mjs [canalGrand] [28-30,...] -> out/O3/build/plain_<block>.json. Owner: O3
import fs from 'node:fs';
import path from 'node:path';
import { rolldown } from 'rolldown';
const root = path.resolve(import.meta.dirname, '../..'), id = process.argv[2] ?? 'canalGrand', skip = new Set((process.argv[3] ?? '28-30').split(','));
const dir = path.join(root, 'out/O3/build');
fs.mkdirSync(dir, { recursive: true });
const bundle = await rolldown({ input: path.join(root, 'src/world/street/house.ts'), external: [], platform: 'node', logLevel: 'silent' });
await bundle.write({ file: path.join(dir, 'house.mjs'), format: 'esm' });
const { houses } = await import('file://' + path.join(dir, 'house.mjs').replaceAll('\\', '/'));
const round = (a) => a.map((v) => Math.round(v * 1e4) / 1e4), out = {};
for (const [stuff, sheet] of houses(id, skip).sheets) { const n = sheet.numbers(); out[stuff] = { position: round(n.position), colour: round(n.colour), index: n.index }; }
fs.writeFileSync(path.join(dir, `plain_${id}.json`), JSON.stringify(out));
console.log(id, Object.entries(out).map(([k, v]) => `${k} ${v.index.length / 3}`).join(', '));
