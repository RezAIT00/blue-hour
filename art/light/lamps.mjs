// Street lamps of S2 for the bake: [x across, y ahead, z up, candela, kelvin, radius]. node art/light/lamps.mjs canalGrand out/O2/bake/canalGrand.lamps.json
import { readFileSync, writeFileSync } from 'node:fs';
const [block, to] = process.argv.slice(2);
const out = JSON.parse(readFileSync('art/objects/placements.json', 'utf8')).filter((p) => p.block === block && p.lamp).map((p) => {
  const [x, y, z] = p.lamp.offset, c = Math.cos(p.yaw), s = Math.sin(p.yaw), { candela, nits, kelvin } = p.lamp;
  return [p.x + c * x + s * z, p.at - (-s * x + c * z), p.y + y, candela, kelvin, Math.sqrt(candela / nits / Math.PI)];
});
writeFileSync(to, JSON.stringify(out));
console.log(out);
