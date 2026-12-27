// Makes the light files small for the net. No card. Every block of 4 x 4 may take the steps of a block shortly before it when nobody can see the difference;
// then gzip finds them again. node art/light/squeeze.mjs --from public/light/loop --to public/light/loop --strength 15 [--only fronts.bin]
// The error is said in stops: 0.01 is one part in 145.
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { gunzipSync, gzipSync } from 'node:zlib';
import { openBlocks } from '../../src/materials/bc6h.ts';
import { loosen, MAGIC, tighten } from '../../src/materials/tight.ts';
const { values: a } = parseArgs({ options: { from: { type: 'string' }, to: { type: 'string' }, strength: { type: 'string', default: '15' }, only: { type: 'string' }, info: { type: 'string', default: 'public/light/loop/info.json' } } });
const info = JSON.parse(fs.readFileSync(a.info, 'utf8')), strength = +a.strength, WEIGHT = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64], WINDOW = 3000;
const wide = (q) => (q === 0 ? 0 : q === 1023 ? 65535 : q * 64 + 32), open = (q) => (wide(q) * 31) / 64, shut = (v) => Math.max(0, Math.min(1023, Math.round((v * 64 / 31 - 32) / 64)));
const size = (v) => (v === 0 ? 1 : 2 * Math.log2(1 + Math.abs(v)) + 1.5);
const wrap = (v) => ((v + 512) & 1023) - 512;

/** Width and height of every picture in the file, by its name and length. */
function sidesOf(name, bytes) {
  const chain = (w, h, n) => Array.from({ length: n }, (_, i) => [w >> i, h >> i]);
  if (name.startsWith('field')) { const half = name.includes('sky') ? 2 : 1; return chain(info.along / half, (info.up * info.slices.length * 4) / half, 1); }
  if (name.startsWith('rounds')) return chain(info.round.size * info.round.across, info.round.size * info.round.down * 2, info.round.levels);
  if (name.startsWith('fronts')) return chain(info.fronts.width, info.fronts.height, info.fronts.levels);
  for (const s of [4096, 2048, 1024, 512, 256]) if (bytes >= s * s) return chain(s, s, bytes > s * s ? 2 : 1);
  throw new Error(name);
}

function squeeze(data, sides, strength) {
  const many = data.length / 16, d32 = new Uint32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.length));
  if (sides.reduce((n, [w, h]) => n + (w * h) / 16, 0) !== many) throw new Error(`${many} blocks do not fit ${JSON.stringify(sides)}`);
  const steps = new Uint8Array(many * 8), ends = Array.from({ length: 6 }, () => new Int32Array(many));
  const past = new Float32Array(WINDOW * 16), pastSteps = new Uint8Array(WINDOW * 16);
  let written = 0, sum = 0, most = 0, kept = 0, flat = 0, again = 0;
  const P = new Float64Array(48), u = new Float32Array(16), own = new Uint8Array(16), off = new Float64Array(16), hist = new Uint32Array(400);
  let from = 0;
  for (const [W, H] of sides) {
    const w = W / 4, h = H / 4;
    for (let y = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, j++) {
      const i = from + j, a0 = d32[i * 4], a1 = d32[i * 4 + 1], a2 = d32[i * 4 + 2], a3 = d32[i * 4 + 3];
      if ((a0 & 31) !== 3) throw new Error('not mode 11');
      const e = [(a0 >>> 5) & 1023, (a0 >>> 15) & 1023, ((a0 >>> 25) | (a1 << 7)) & 1023, (a1 >>> 3) & 1023, (a1 >>> 13) & 1023, ((a1 >>> 23) | (a2 << 9)) & 1023];
      for (let k = 0; k < 16; k++) own[k] = k === 0 ? (a2 >>> 1) & 7 : k < 8 ? (a2 >>> (4 * k)) & 15 : (a3 >>> (4 * (k - 8))) & 15;
      if (e[0] * 0.3 + e[1] + e[2] * 0.2 > e[3] * 0.3 + e[4] + e[5] * 0.2) { e.push(...e.splice(0, 3)); for (let k = 0; k < 16; k++) own[k] = 15 - own[k]; }
      const mean = [0, 0, 0];
      for (let k = 0; k < 16; k++) for (let c = 0; c < 3; c++) { const v = (open(e[c]) * (64 - WEIGHT[own[k]]) + open(e[c + 3]) * WEIGHT[own[k]]) / 64; P[k * 3 + c] = v; mean[c] += v / 16; }
      const line = [0, 1, 2].map((c) => (open(e[c + 3]) - open(e[c])) / 64), len2 = line[0] ** 2 + line[1] ** 2 + line[2] ** 2;
      let um = 0; for (let k = 0; k < 16; k++) um += WEIGHT[own[k]] / 16;
      let spread = 0; for (let k = 0; k < 16; k++) { u[k] = WEIGHT[own[k]] - um; spread += u[k] * u[k]; }
      const total = spread * len2 / 48; // error a value has when the whole block is one colour
      // What the neighbours let expect, to price the ends.
      const guess = (v) => { const p = from + j; if (x === 0) return y === 0 ? 0 : v[p - w]; if (y === 0) return v[p - 1]; const l = v[p - 1], b = v[p - w], c = v[p - w - 1], lo = Math.min(l, b), hi = Math.max(l, b); return c >= hi ? lo : c <= lo ? hi : l + b - c; };
      const hope = ends.map(guess);
      const planes = (q) => { const [r0, g0, b0, r1, g1, b1] = q, dg = g1 - g0; return [g0, wrap(r0 - g0), wrap(b0 - g0), wrap(dg), wrap(r1 - r0 - dg), wrap(b1 - b0 - dg)]; };
      const from6 = ([g, r, b, dg, dr, db]) => { const g0 = g & 1023, r0 = (g0 + r) & 1023, b0 = (g0 + b) & 1023; return [r0, g0, b0, (r0 + dg + dr) & 1023, (g0 + dg) & 1023, (b0 + dg + db) & 1023]; };
      const price = (pl) => { let n = 0; for (let k = 0; k < 6; k++) n += size(k === 0 ? pl[k] - hope[k] : wrap(pl[k] - hope[k])); return n; };
      const wrong = (q, st) => { let n = 0; for (let c = 0; c < 3; c++) { const lo = open(q[c]), hi = open(q[c + 3]); for (let k = 0; k < 16; k++) { const s = WEIGHT[st[k]] / 64, d = lo + (hi - lo) * s - P[k * 3 + c]; n += d * d; } } return n / 48; };
      let best = null;
      const offer = (q, st, bits, kind) => {
        const pl = planes(q);
        let err = wrong(q, st), J = err + strength * (bits + price(pl));
        // Ends that are what one expects cost nothing: take them over where that is not seen.
        let now = pl;
        for (let k = 0; k < 6; k++) { if (now[k] === hope[k]) continue; const t = now.slice(); t[k] = hope[k]; const tq = from6(t); if (tq.some((v, n) => Math.abs(v - q[n]) > 24)) continue; const te = wrong(tq, st), tJ = te + strength * (bits + price(planes(tq))); if (tJ < J) { J = tJ; err = te; now = planes(tq); } }
        if (!best || J < best.J) best = { J, err, pl: now, st: Uint8Array.from(st), kind };
      };
      offer(e, own, 60, 0);
      const flatEnds = mean.map(shut); offer([...flatEnds, ...flatEnds], new Uint8Array(16), 3, 1);
      if (total > 1) {
        // The past block whose steps run most like ours, whatever the ends.
        let top = -1, at = -1, top2 = -1, at2 = -1; const n = Math.min(written, WINDOW), last = (written - 1) % WINDOW, need = Math.sqrt(spread) * 0.8;
        for (let p = 0; p < n; p++) {
          const o = p * 16;
          const v = past[o] * u[0] + past[o + 1] * u[1] + past[o + 2] * u[2] + past[o + 3] * u[3] + past[o + 4] * u[4] + past[o + 5] * u[5] + past[o + 6] * u[6] + past[o + 7] * u[7]
            + past[o + 8] * u[8] + past[o + 9] * u[9] + past[o + 10] * u[10] + past[o + 11] * u[11] + past[o + 12] * u[12] + past[o + 13] * u[13] + past[o + 14] * u[14] + past[o + 15] * u[15];
          if (v > top) { top2 = top; at2 = at; top = v; at = p; } else if (v > top2) { top2 = v; at2 = p; }
        }
        for (const [v, p] of [[top, at], [top2, at2], [0, last]]) {
          if (p < 0 || (p !== last && v < need && (spread - v * v) * len2 / 48 > total * 0.9)) continue;
          const st = pastSteps.subarray(p * 16, p * 16 + 16);
          let sm = 0, ss = 0; for (let k = 0; k < 16; k++) sm += WEIGHT[st[k]] / 1024;
          const cs = [0, 0, 0]; for (let k = 0; k < 16; k++) { const s = WEIGHT[st[k]] / 64 - sm; ss += s * s; for (let c = 0; c < 3; c++) cs[c] += s * P[k * 3 + c]; }
          if (ss < 1e-6) continue;
          const q = [0, 0, 0, 0, 0, 0]; for (let c = 0; c < 3; c++) { const g = cs[c] / ss; q[c] = shut(Math.max(0, mean[c] - g * sm)); q[c + 3] = shut(Math.max(0, mean[c] + g * (1 - sm))); }
          offer(q, st, p === last ? 3 : 20, 2);
        }
      }
      const { pl, st, err, kind } = best;
      for (let k = 0; k < 6; k++) ends[k][i] = pl[k];
      for (let k = 0; k < 8; k++) steps[i * 8 + k] = st[k * 2] | (st[k * 2 + 1] << 4);
      sum += err; most = Math.max(most, err); hist[Math.min(399, Math.round(Math.sqrt(err)))]++;
      if (kind === 0) kept++; else if (kind === 1) flat++; else again++;
      { // remember it
        const o = (written % WINDOW) * 16; let m = 0, n = 0; for (let k = 0; k < 16; k++) { m += WEIGHT[st[k]] / 16; pastSteps[o + k] = st[k]; }
        for (let k = 0; k < 16; k++) n += (WEIGHT[st[k]] - m) ** 2; n = n > 0 ? 1 / Math.sqrt(n) : 0;
        for (let k = 0; k < 16; k++) past[o + k] = (WEIGHT[st[k]] - m) * n;
        written++;
      }
    }
    from += w * h;
  }
  let left = many * 0.01, worst = 399; while (left > 0 && worst > 0) left -= hist[worst--];
  return { file: tighten(sides.map(([w, h]) => [w / 4, h / 4]), steps, ends), mean: Math.sqrt(sum / many) / 1024, hundredth: worst / 1024, most: Math.sqrt(most) / 1024, kept: kept / many, flat: flat / many, again: again / many };
}

fs.mkdirSync(a.to, { recursive: true });
let before = 0, after = 0;
for (const f of fs.readdirSync(a.from)) {
  if (!f.endsWith('.bin') || (a.only && !a.only.split(',').includes(f))) continue;
  const raw = fs.readFileSync(`${a.from}/${f}`), data = raw[0] === 0x1f ? gunzipSync(raw) : raw, t = Date.now();
  // Never twice: every time a little is lost.
  if (data.readUInt32LE(0) === MAGIC) { if (a.from !== a.to) fs.copyFileSync(`${a.from}/${f}`, `${a.to}/${f}`); console.log(`${f} is small already`); continue; }
  const made = squeeze(data, sidesOf(f, data.length), strength), out = gzipSync(made.file, { level: 9 });
  fs.writeFileSync(`${a.to}/${f}.new`, out); fs.renameSync(`${a.to}/${f}.new`, `${a.to}/${f}`); // a new file: others may hold the old one by a hard link
  const back = Date.now(); const again = loosen(made.file.slice().buffer), ms = Date.now() - back;
  if (again.byteLength !== data.length) throw new Error(`${f}: ${again.byteLength} instead of ${data.length}`);
  // The proof: both opened as the card opens them, dot by dot.
  const [w, h] = sidesOf(f, data.length)[0], A = openBlocks(data, w, h), B = openBlocks(new Uint8Array(again), w, h); let off = 0, far = 0;
  for (let i = 0; i < A.length; i++) if ((i & 3) < 3) { const d = Math.abs(A[i] - B[i]) / 1024; off += d * d; if (d > far) far = d; }
  before += raw.length; after += out.length;
  console.log(`${f} ${(raw.length / 1e6).toFixed(2)} -> ${(out.length / 1e6).toFixed(2)} MB, off by ${made.mean.toFixed(4)} stops, 1 % of the blocks over ${made.hundredth.toFixed(3)}, most ${made.most.toFixed(3)}; own ${(made.kept * 100).toFixed(0)} %, one colour ${(made.flat * 100).toFixed(0)} %, taken again ${(made.again * 100).toFixed(0)} %; read back ${Math.sqrt(off / A.length * 4 / 3).toFixed(4)}, one dot at most ${far.toFixed(3)}; opened in ${ms} ms (${((back - t) / 1000).toFixed(0)} s to pack)`);
}
console.log(`all ${(before / 1e6).toFixed(2)} -> ${(after / 1e6).toFixed(2)} MB`);
