// Fewer triangles for one mesh, seams kept. O4. node less.mjs <in.bin> <out.bin> <points> <corners> <target triangles> <error in metres> [weight of the normals]
import { MeshoptSimplifier as S } from 'meshoptimizer';
import fs from 'node:fs';
const [from, to, nv, ni, target, error, nw = '0.4'] = process.argv.slice(2); await S.ready;
const b = fs.readFileSync(from), v = +nv, x = new Float32Array(b.buffer, b.byteOffset, v * 3), n = new Float32Array(b.buffer, b.byteOffset + v * 12, v * 3), i = new Uint32Array(b.buffer, b.byteOffset + v * 24, +ni);
const size = S.getScale(x, 3), [less, e] = S.simplifyWithAttributes(i, x, 3, n, 3, [+nw * 0.05, +nw * 0.05, +nw * 0.05], null, +target * 3, +error / size, []);
fs.writeFileSync(to, Buffer.from(less.buffer, less.byteOffset, less.byteLength)); console.log(`${i.length / 3} -> ${less.length / 3} triangles, off by ${(e * size * 1000).toFixed(1)} mm`);
