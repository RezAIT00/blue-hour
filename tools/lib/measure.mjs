// The arithmetic behind the checks. No browser, no files: tests/measure.test.ts feeds it runs whose answer is known.

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
export const quantile = (a, q) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] : 0);

export const speedBands = [[0, 6.5], [6.5, 7.75], [7.75, 9.25], [9.25, 10.5], [10.5, 99]];
const bandName = (s) => { const [a, b] = speedBands.find(([lo, hi]) => s >= lo && s < hi); return b === 99 ? `over ${a} m/s` : a === 0 ? `under ${b} m/s` : `${a} to ${b} m/s`; };

/**
 * One row for each time a foot was down, from its footContact to its footLift.
 * slip: centimetres the touching part of the sole slid over the stone, added up. hover: how high the lowest point of the
 * sole hung over the stone in the middle of the contact. sink: how deep it went in. lateMs: the drawn sole meets the
 * stone this long after the event says so (negative: before).
 */
export function plants({ frames, events }) {
  const rows = [];
  if (frames.length < 2) return rows;
  const t0 = frames[0].t, dt = frames[1].t - t0;
  const at = (t) => Math.round((t - t0) / dt);
  for (const foot of ['left', 'right']) {
    const mine = events.filter((e) => e.foot === foot && (e.type === 'footContact' || e.type === 'footLift'));
    for (let i = 0; i < mine.length; i++) {
      if (mine[i].type !== 'footContact') continue;
      const down = mine[i], up = mine.slice(i + 1).find((e) => e.type === 'footLift');
      const again = mine.slice(i + 1).find((e) => e.type === 'footContact');
      if (!up || (again && again.time < up.time)) {
        if (again) rows.push({ foot, t: down.time, bucket: 'no footLift', missing: true });
        continue;
      }
      const a = at(down.time), b = at(up.time) - 1;
      if (a < 1 || b >= frames.length || b - a < 2) continue;
      const span = frames.slice(a, b + 1);
      const first = span[0];
      const middle = span.slice(Math.floor(span.length * 0.2), Math.ceil(span.length * 0.8));
      // The step into the first frame belongs to the swing, so the slip starts one frame later.
      const slip = span.slice(1).reduce((s, f) => s + f[foot].slip, 0) * 100;
      // From the event outwards: a foot that brushes the stone while it swings has not landed yet.
      const down8 = (k) => frames[k][foot].clear < 0.008;
      let touch = a;
      if (down8(a)) while (touch > Math.max(0, a - 12) && down8(touch - 1)) touch--;
      else while (touch !== null && !down8(touch)) touch = touch < Math.min(frames.length - 1, a + 12) ? touch + 1 : null;
      const turning = span.some((f) => f.turning);
      const gait = first.locomotion === 'run' || first.locomotion === 'sprint' || first.locomotion.startsWith('turn');
      rows.push({
        foot, t: down.time, d: first.d, speed: first.speed, ms: (up.time - down.time) * 1000,
        bucket: turning ? 'in the turn' : gait ? bandName(first.speed) : first.locomotion,
        slip, hover: quantile(middle.map((f) => f[foot].clear), 0.5) * 100, sink: Math.max(0, -Math.min(...span.map((f) => f[foot].clear))) * 100,
        lateMs: touch === null ? null : (touch - a) * dt * 1000,
      });
    }
  }
  return rows.sort((x, y) => x.t - y.t);
}

export function feetSummary(rows, limit = { mean: 2, worst: 4 }) {
  const good = rows.filter((r) => !r.missing);
  const buckets = [...new Set(good.map((r) => r.bucket))].map((name) => {
    const list = good.filter((r) => r.bucket === name);
    const worst = list.reduce((a, b) => (b.slip > a.slip ? b : a));
    const late = list.filter((r) => r.lateMs !== null).map((r) => Math.abs(r.lateMs));
    return {
      name, plants: list.length, mean: mean(list.map((r) => r.slip)), worst: worst.slip, worstAt: worst.t, worstFoot: worst.foot,
      hover: Math.max(...list.map((r) => r.hover)), sink: Math.max(...list.map((r) => r.sink)), stanceMs: mean(list.map((r) => r.ms)),
      eventOffMs: late.length ? Math.max(...late) : null, neverTouched: list.length - late.length,
    };
  }).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  const slips = good.map((r) => r.slip);
  const total = { plants: good.length, mean: mean(slips), worst: slips.length ? Math.max(...slips) : 0, missingLift: rows.length - good.length };
  return { buckets, total, ok: good.length > 0 && total.mean <= limit.mean && total.worst <= limit.worst && total.missingLift === 0 && buckets.every((b) => b.neverTouched === 0) };
}

/**
 * The moments her left foot passes under her hips while it is down, between two samples. Contact events fall on whole
 * simulation steps, and in 8 ms a foot travels 6 cm, which would hide any loop.
 */
export function passes({ samples, times, joints }) {
  const foot = joints.indexOf('foot_l') * 3, hip = joints.indexOf('pelvis') * 3;
  const out = [];
  const behind = (row) => row[foot + 2] - row[hip + 2]; // she runs towards -Z in her own space
  const low = quantile(samples.map((r) => r[foot + 1]), 0.35);
  for (let i = 0; i + 1 < samples.length; i++) {
    const a = behind(samples[i]), b = behind(samples[i + 1]);
    if (a < 0 && b >= 0 && samples[i][foot + 1] <= low + 0.04) out.push(times[i] + ((times[i + 1] - times[i]) * -a) / (b - a));
  }
  return out;
}
/** Cuts a pose recording into strides (left foot to left foot) and brings each to `n` equal moments. */
export function strides(record, n = 32) {
  const { samples, times } = record;
  const contacts = record.joints ? passes(record) : record.contacts;
  const out = [];
  const pose = (t) => {
    const x = Math.min(samples.length - 1.001, Math.max(0, (t - times[0]) / (times[1] - times[0])));
    const i = Math.floor(x), u = x - i;
    return samples[i].map((v, k) => v + (samples[i + 1][k] - v) * u);
  };
  for (let i = 0; i + 1 < contacts.length; i++) {
    const [a, b] = [contacts[i], contacts[i + 1]];
    if (b - a < 0.3 || b - a > 1.2 || b > times.at(-1)) continue;
    out.push({ t: a, seconds: b - a, poses: Array.from({ length: n }, (_, k) => pose(a + ((b - a) * k) / n)) });
  }
  return out;
}
/** Root mean square distance between the same joints at the same moment of two strides, in centimetres. */
export function strideDistance(a, b) {
  let sum = 0, count = 0;
  for (let k = 0; k < a.poses.length; k++) {
    const p = a.poses[k], q = b.poses[k];
    for (let j = 0; j < p.length; j += 3) {
      sum += (p[j] - q[j]) ** 2 + (p[j + 1] - q[j + 1]) ** 2 + (p[j + 2] - q[j + 2]) ** 2;
      count++;
    }
  }
  return Math.sqrt(sum / count) * 100;
}
/**
 * The two most alike strides, and whether the whole run repeats with a fixed period.
 * The limits, 0.5 cm for the closest pair and 1 cm for a period, are a judgement, not a measured human value: the capture
 * at hand has no long straight run. They catch a clip that plays again. They do not replace looking.
 */
export function repeats(list, limit = 0.5) {
  if (list.length < 8) return { ok: false, strides: list.length, reason: 'fewer than 8 strides recorded' };
  let closest = { cm: Infinity };
  const all = [];
  const lags = [];
  for (let lag = 1; lag < list.length; lag++) {
    const row = [];
    for (let i = 0; i + lag < list.length; i++) {
      const cm = strideDistance(list[i], list[i + lag]);
      row.push(cm);
      all.push(cm);
      if (cm < closest.cm) closest = { cm, a: list[i].t, b: list[i + lag].t };
    }
    if (row.length >= 4) lags.push({ lag, cm: quantile(row, 0.5) }); // the middle one: a jump or a turn in between must not hide a loop
  }
  const median = quantile(all, 0.5);
  const least = Math.min(...lags.map((l) => l.cm));
  const best = lags.find((l) => l.cm <= Math.max(least * 1.3, least + 0.1)); // the shortest period that fits, not a multiple of it
  const loop = best.cm < limit * 2 || best.cm < median * 0.35 ? { everyStrides: best.lag, seconds: mean(list.map((s) => s.seconds)) * best.lag, cm: best.cm } : null;
  return { ok: closest.cm >= limit && !loop, strides: list.length, closest, median, loop, cadence: 120 / mean(list.map((s) => s.seconds)) };
}

// ---------- Pictures. Pixels are RGB bytes, `mask` is one byte a pixel ----------

export const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Percentages of the picture: `clipped` all three channels at the top, `anyClipped` one of them, `crushed` flat black. */
export function range(px) {
  let clipped = 0, any = 0, crushed = 0;
  const n = px.length / 3;
  for (let i = 0; i < px.length; i += 3) {
    const lo = Math.min(px[i], px[i + 1], px[i + 2]), hi = Math.max(px[i], px[i + 1], px[i + 2]);
    if (lo >= 253) clipped++;
    if (hi >= 254) any++;
    if (hi <= 4) crushed++;
  }
  return { clipped: (100 * clipped) / n, anyClipped: (100 * any) / n, crushed: (100 * crushed) / n };
}
export function hsv(r, g, b) {
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), c = hi - lo;
  const h = c === 0 ? 0 : hi === r ? 60 * (((g - b) / c + 6) % 6) : hi === g ? 60 * ((b - r) / c + 2) : 60 * ((r - g) / c + 4);
  return [h, hi === 0 ? 0 : c / hi, hi / 255];
}
/** Saffron as the eye sees it. The band follows her jacket as it is drawn: see saffronOf. */
export const isSaffron = (r, g, b, { hue = 42, spread = 12, saturation = 0.55 } = {}) => { const [h, s, v] = hsv(r, g, b); return Math.abs(h - hue) <= spread && s >= saturation && v >= 0.3; };
/** Hue and saturation of the lit part of her jacket. Anything as yellow as its duller half competes with it. */
export function saffronOf(px, jacket) {
  const h = [], s = [];
  for (let i = 0; i < jacket.length; i++) {
    if (jacket[i] <= 127) continue;
    const c = hsv(px[i * 3], px[i * 3 + 1], px[i * 3 + 2]);
    if (c[2] < 0.35) continue;
    h.push(c[0]);
    s.push(c[1]);
  }
  return h.length < 500 ? null : { hue: quantile(h, 0.5), spread: 10, saturation: Math.max(0.5, quantile(s, 0.4)), pixels: h.length };
}
/** Saturated yellow outside the mask, grown by `grow` pixels. Returns its share and a map of where it is. */
export function yellowOutside(px, mask, width, height, band = undefined, grow = 6) {
  const near = dilate(mask, width, height, grow);
  const map = new Uint8Array(width * height);
  let count = 0, inside = 0, insideAll = 0;
  for (let i = 0; i < map.length; i++) {
    if (mask[i] <= 127) continue;
    insideAll++;
    if (isSaffron(px[i * 3], px[i * 3 + 1], px[i * 3 + 2], band)) inside++;
  }
  // Averages of 4 x 4 pixels: a patch draws the eye, a speck of noise does not.
  for (let y = 0; y + 4 <= height; y += 4) for (let x = 0; x + 4 <= width; x += 4) {
    const c = [0, 0, 0];
    let hers = false;
    for (let j = y; j < y + 4; j++) for (let i = x; i < x + 4; i++) {
      const k = j * width + i;
      if (near[k]) hers = true;
      for (let q = 0; q < 3; q++) c[q] += px[k * 3 + q] / 16;
    }
    if (hers || !isSaffron(...c, band)) continue;
    for (let j = y; j < y + 4; j++) map.fill(255, j * width + x, j * width + x + 4);
    count += 16;
  }
  // Where most of it is: the 64 x 64 square with the largest share.
  let most = 0, place = null;
  for (let y = 0; y < height; y += 64) for (let x = 0; x < width; x += 64) {
    let n = 0;
    for (let j = y; j < Math.min(height, y + 64); j += 4) for (let i = x; i < Math.min(width, x + 64); i += 4) if (map[j * width + i]) n++;
    if (n > most) { most = n; place = [x + 32, y + 32]; }
  }
  return { place, percent: (100 * count) / map.length, insidePercent: insideAll ? (100 * inside) / insideAll : 0, map };
}
export function dilate(mask, width, height, r) {
  const pass = (src, w, h, get, set) => {
    for (let y = 0; y < h; y++) {
      let last = -Infinity;
      for (let x = 0; x < w; x++) { if (get(src, x, y)) last = x; if (x - last <= r) set(x, y); }
      last = Infinity;
      for (let x = w - 1; x >= 0; x--) { if (get(src, x, y)) last = x; if (last - x <= r) set(x, y); }
    }
  };
  const a = new Uint8Array(width * height), b = new Uint8Array(width * height);
  pass(mask, width, height, (m, x, y) => m[y * width + x] > 127, (x, y) => { a[y * width + x] = 1; });
  pass(a, height, width, (m, y, x) => m[y * width + x], (y, x) => { b[y * width + x] = 1; });
  return b;
}

/**
 * Shimmer where nothing moves: `frames` are grey pictures from a camera that stands still. For each block, how much a
 * pixel jumps away from the average of the pictures before and after it. Blocks whose own average drifts are moving things
 * and are left out.
 */
export function shimmer(frames, width, height, block = 16) {
  const bw = Math.floor(width / block), bh = Math.floor(height / block);
  const map = new Float32Array(bw * bh).fill(-1);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    let flicker = 0, n = 0;
    const averages = frames.map((f) => {
      let s = 0;
      for (let y = 0; y < block; y++) for (let x = 0; x < block; x++) s += f[(by * block + y) * width + bx * block + x];
      return s / (block * block);
    });
    if (Math.max(...averages) - Math.min(...averages) > 2.5) continue;
    for (let t = 1; t + 1 < frames.length; t++) for (let y = 0; y < block; y++) for (let x = 0; x < block; x++) {
      const i = (by * block + y) * width + bx * block + x;
      flicker += Math.abs(frames[t][i] - (frames[t - 1][i] + frames[t + 1][i]) / 2);
      n++;
    }
    map[by * bw + bx] = flicker / n;
  }
  // Film grain lies evenly over everything. What the quiet half of the picture does is grain, what goes beyond it is shimmer.
  const grain = quantile([...map].filter((v) => v >= 0), 0.5);
  for (let i = 0; i < map.length; i++) if (map[i] >= 0) map[i] = Math.sqrt(Math.max(0, map[i] ** 2 - grain ** 2));
  const still = [...map].filter((v) => v >= 0);
  return { stillShare: still.length / map.length, grain, mean: mean(still), p95: quantile(still, 0.95), worst: still.length ? Math.max(...still) : 0, map, bw, bh };
}

/**
 * What is left of the change between two grey pictures after each block has been allowed to move by up to `reach` pixels.
 * `from` maps a pixel of `b` to where the turn of the camera alone would have it in `a` (or null).
 */
export function residual(a, b, width, height, { block = 12, reach = 6, from = null } = {}) {
  let base = a;
  if (from) {
    base = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const [u, v] = from(x, y);
      const ui = Math.round(u), vi = Math.round(v);
      base[y * width + x] = ui >= 0 && vi >= 0 && ui < width && vi < height ? a[vi * width + ui] : 0;
    }
  }
  const bw = Math.floor(width / block), bh = Math.floor(height / block);
  const out = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    const x0 = bx * block, y0 = by * block;
    let best = Infinity;
    // Rings outward from no motion, so that the usual small motions end the search early.
    for (let r = 0; r <= reach && best > block * block * 1.5; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (x0 + dx < 0 || y0 + dy < 0 || x0 + dx + block > width || y0 + dy + block > height) continue;
      let s = 0;
      for (let y = 0; y < block && s < best; y++) {
        const p = (y0 + y) * width + x0, q = (y0 + y + dy) * width + x0 + dx;
        for (let x = 0; x < block; x++) s += Math.abs(b[p + x] - base[q + x]);
      }
      if (s < best) best = s;
    }
    out[by * bw + bx] = best / (block * block);
  }
  return { map: out, bw, bh };
}
/**
 * A pop is a block whose unexplained change is far above what the same place shows in the pictures around it.
 * `maps` has one residual map per pair of pictures. A lamp that flies past the lens changes too much as well, but there and then
 * beside it for three pairs or more in a row; a pop or a flash is over after one or two. `passing` counts what was left out for that.
 */
export function pops(maps, bw, bh, { times = 5, floor = 9, around = 5, blocks = 4, passes = 3 } = {}) {
  const found = [];
  found.passing = 0;
  for (let t = 0; t < maps.length; t++) {
    let hot = [];
    for (let i = 0; i < bw * bh; i++) {
      const v = maps[t][i];
      if (v < floor) continue;
      const near = [];
      const bx = i % bw, by = (i / bw) | 0;
      for (let k = Math.max(0, t - around); k <= Math.min(maps.length - 1, t + around); k++) {
        if (k === t) continue;
        let m = 0;
        for (let y = Math.max(0, by - 1); y <= Math.min(bh - 1, by + 1); y++) for (let x = Math.max(0, bx - 1); x <= Math.min(bw - 1, bx + 1); x++) m = Math.max(m, maps[k][y * bw + x]);
        near.push(m);
      }
      if (v > times * Math.max(1, quantile(near, 0.5))) hot.push({ bx, by, v });
    }
    if (hot.length < blocks) continue;
    const before = hot.length;
    hot = clusters(hot).filter((c) => !passesBy(maps, bw, bh, t, c, passes)).flat();
    if (hot.length < blocks) { if (before >= blocks) found.passing++; continue; }
    const x = hot.map((h) => h.bx), y = hot.map((h) => h.by);
    found.push({ pair: t, blocks: hot.length, strength: Math.max(...hot.map((h) => h.v)), box: [Math.min(...x) / bw, Math.min(...y) / bh, (Math.max(...x) + 1) / bw, (Math.max(...y) + 1) / bh] });
  }
  return found;
}
/** Hot blocks that belong together: no more than one block between them. */
function clusters(hot) {
  const left = new Set(hot), out = [];
  for (const first of hot) {
    if (!left.delete(first)) continue;
    const c = [first];
    for (let i = 0; i < c.length; i++) for (const h of left) if (Math.max(Math.abs(h.bx - c[i].bx), Math.abs(h.by - c[i].by)) <= 2) { left.delete(h); c.push(h); }
    out.push(c);
  }
  return out;
}
/** True when the change goes on beside the cluster in the pairs before or after it, `passes` pairs in a row with this one. */
function passesBy(maps, bw, bh, t, cluster, passes) {
  const xs = cluster.map((h) => h.bx), ys = cluster.map((h) => h.by);
  const loud = Math.max(...cluster.map((h) => h.v)) * 0.35, small = cluster.length < (bw * bh) / 20; // nothing that passes fills the picture
  if (!small) return false;
  let length = 1;
  for (const way of [-1, 1]) for (let n = 1; n < passes && maps[t + way * n]; n++) {
    const r = 3 * n, map = maps[t + way * n];
    let blocks = 0;
    for (let y = Math.max(0, Math.min(...ys) - r); y <= Math.min(bh - 1, Math.max(...ys) + r); y++) for (let x = Math.max(0, Math.min(...xs) - r); x <= Math.min(bw - 1, Math.max(...xs) + r); x++) if (map[y * bw + x] >= loud) blocks++;
    if (blocks < 2) break;
    length++;
  }
  return length >= passes;
}

// ---------- Patterns. Sizes are given in pixels of the picture ----------

const linear = Float32Array.from({ length: 256 }, (_, v) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
/** Mean over a square of 2r + 1 pixels, twice, counting only what `on` marks. */
function blurred(src, on, w, h, r) {
  let a = new Float32Array(src.length), n = new Float32Array(src.length);
  for (let i = 0; i < a.length; i++) if (on[i]) { a[i] = src[i]; n[i] = 1; }
  const line = (v, start, step, count) => {
    const row = new Float32Array(count);
    let sum = 0;
    for (let k = 0; k < Math.min(r, count); k++) sum += v[start + k * step];
    for (let k = 0; k < count; k++) {
      if (k + r < count) sum += v[start + (k + r) * step];
      if (k - r - 1 >= 0) sum -= v[start + (k - r - 1) * step];
      row[k] = sum;
    }
    for (let k = 0; k < count; k++) v[start + k * step] = row[k];
  };
  for (const v of [a, n]) for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) line(v, y * w, 1, w);
    for (let x = 0; x < w; x++) line(v, x, w, h);
  }
  for (let i = 0; i < a.length; i++) a[i] = n[i] > 1e-3 ? a[i] / n[i] : 0;
  return a;
}
const lightness = (px, floor = 0.004) => { // natural logarithm of the light, so that a pattern counts the same in sun and in shade
  const out = new Float32Array(px.length / 3);
  for (let i = 0, k = 0; i < out.length; i++, k += 3) out[i] = Math.log(0.2126 * linear[px[k]] + 0.7152 * linear[px[k + 1]] + 0.0722 * linear[px[k + 2]] + floor);
  return out;
};

/**
 * How plain a piece of cloth is, inside its outline (D25).
 * hue: middle and spread (5 to 95 percent) in degrees. bright: the same for brightness, 0 to 255; sun, shade and folds are in it.
 * pattern: how much the light on a spot differs from its surroundings of 1/12 of the outline's height, in percent. Crinkle,
 * leopard spots and mud raise it, broad soaked zones and soft folds hardly do. busy: share of the cloth where that is over 15 percent.
 */
export function plainness(px, mask, w, h) {
  let top = h, bottom = 0, count = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i] > 127) { const y = (i / w) | 0; if (y < top) top = y; if (y > bottom) bottom = y; count++; }
  if (count < 400) return null;
  const tall = bottom - top + 1, r = Math.max(2, Math.round(tall / 24));
  const all = new Uint8Array(mask.length).fill(1), solid = Float32Array.from(mask, (v) => (v > 127 ? 1 : 0));
  const edge = blurred(solid, all, w, h, Math.max(1, Math.round(tall / 90))); // the rim is half background and full of light from behind
  const on = new Uint8Array(mask.length), light = lightness(px), hues = [], brights = [];
  for (let i = 0; i < on.length; i++) if (edge[i] > 0.98) on[i] = 1;
  const around = blurred(light, on, w, h, r), map = new Uint8Array(mask.length);
  let sum = 0, busy = 0, n = 0;
  for (let i = 0; i < on.length; i++) {
    if (!on[i]) continue;
    const [R, G, B] = [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]], hi = Math.max(R, G, B), lo = Math.min(R, G, B);
    const off = Math.abs(Math.expm1(light[i] - around[i]));
    sum += off; n++;
    if (off > 0.15) { busy++; map[i] = 255; }
    brights.push(luma(R, G, B));
    if (hi - lo > 12) hues.push(hi === R ? ((60 * (G - B)) / (hi - lo) + 360) % 360 : hi === G ? 120 + (60 * (B - R)) / (hi - lo) : 240 + (60 * (R - G)) / (hi - lo));
  }
  if (n < 200) return null;
  const spread = (a) => { const s = Float32Array.from(a).sort(), q = (x) => s[Math.min(s.length - 1, Math.floor(s.length * x))]; return { middle: q(0.5), low: q(0.05), high: q(0.95), spread: q(0.95) - q(0.05) }; };
  const turned = hues.map((x) => (x > 180 ? x - 360 : x)); // yellow and red lie on both sides of 0
  return { tall, share: (100 * count) / mask.length, hue: turned.length ? spread(turned) : null, bright: spread(brights), pattern: (100 * sum) / n, busy: (100 * busy) / n, map };
}

/**
 * What the face of the flood is made of (D24), in percent of its outline. `metre`: pixels in one metre at the water.
 * smooth: nothing finer than 0.3 m on it, and not white. Small hard glints do not count against it.
 * foam: torn and bright. mist: smooth and white. torn: rough and not bright, the look of wool, hedge or dough.
 */
export function floodFace(px, mask, w, h, metre, { limit = 0.09, white = 140 } = {}) {
  const FLOOR = 0.03; // ripples in water that is nearly black are not seen
  const on = Uint8Array.from(mask, (v) => (v > 127 ? 1 : 0)), light = lightness(px, FLOOR);
  const r = Math.max(2, Math.round((metre * 0.3) / 4)); // two passes of this square reach over 0.3 m
  const around = blurred(light, on, w, h, r), off = new Float32Array(light.length);
  for (let i = 0; i < off.length; i++) off[i] = Math.min(0.35, Math.abs(light[i] - around[i]));
  const rough = blurred(off, on, w, h, r);
  let lit = 0;
  for (let i = 0; i < on.length; i++) lit += on[i];
  if (lit < 400) return null;
  const level = Math.log(linear[white] + FLOOR), total = [0, 0, 0];
  const kinds = { smooth: 0, foam: 0, mist: 0, torn: 0 }, map = new Uint8Array(on.length);
  for (let i = 0; i < on.length; i++) {
    if (!on[i]) continue;
    const bright = around[i] > level, kind = rough[i] < limit ? (bright ? 'mist' : 'smooth') : bright ? 'foam' : 'torn';
    kinds[kind]++;
    map[i] = { smooth: 1, foam: 2, mist: 3, torn: 4 }[kind];
    if (kind === 'foam') for (let c = 0; c < 3; c++) total[c] += px[i * 3 + c];
  }
  const foamColour = kinds.foam ? total.map((v) => Math.round(v / kinds.foam)) : null;
  for (const k of Object.keys(kinds)) kinds[k] = (100 * kinds[k]) / lit;
  return { ...kinds, foamColour, share: (100 * lit) / on.length, map, rough };
}

/**
 * How far points of her face travel over the picture while the shutter is open (D27). `rows` has one entry a picture:
 * { t, points: [[x, y], ...] in pixels of 1920 x 1080, head: [side, up], camera: [side, up] in metres }.
 * follows: share of the head's own bobbing and swaying that the camera takes up, 0 to 1.
 */
export function faceSmear(rows, shutter = 0.5) {
  const moves = [];
  for (let i = 1; i < rows.length; i++) {
    const d = rows[i].points.map((p, k) => [p[0] - rows[i - 1].points[k][0], p[1] - rows[i - 1].points[k][1]]);
    const far = d.map(([x, y]) => Math.hypot(x, y) * shutter), k = far.indexOf(Math.max(...far));
    moves.push({ t: rows[i].t, px: far[k], side: Math.abs(d[k][0]) * shutter, up: Math.abs(d[k][1]) * shutter });
  }
  if (moves.length < 6) return null;
  const all = moves.map((m) => m.px), worst = moves.reduce((a, b) => (b.px > a.px ? b : a));
  const follow = [0, 1].map((axis) => {
    const step = (key) => rows.slice(1).map((r, i) => r[key][axis] - rows[i][key][axis]);
    const h = step('head'), c = step('camera'), mh = mean(h), mc = mean(c);
    const v = h.reduce((s, x) => s + (x - mh) ** 2, 0);
    // Under 1.5 mm a picture there is nothing to follow, and the share would be noise.
    return Math.sqrt(v / Math.max(1, h.length)) > 0.0015 ? h.reduce((s, x, i) => s + (x - mh) * (c[i] - mc), 0) / v : null;
  });
  return { pictures: moves.length, middle: quantile(all, 0.5), most: quantile(all, 0.95), worst, over: (100 * all.filter((x) => x > 6).length) / all.length, follows: { side: follow[0], up: follow[1] }, moves };
}

/** D28. `rows` hold t, speed, lean, turning, plain (on the ground and neither jumping nor sliding). */
export function leanOf(rows) {
  const moving = rows.find((r) => r.speed > 0.5)?.t ?? Infinity;
  const outOf = rows.find((r, i) => i > 0 && rows[i - 1].turning && !r.turning)?.t ?? Infinity;
  const into = rows.find((r) => r.turning)?.t ?? Infinity;
  // Cruising: a second and a half of plain running lies behind her, and no corner within a second.
  let since = -Infinity;
  const cruise = rows.filter((r) => { if (!r.plain) since = r.t; return r.t - since > 1.5 && r.t > moving + 2.5 && r.t < into - 1; });
  const part = (list, want) => {
    const v = list.map((r) => r.lean);
    return v.length ? { n: v.length, mean: mean(v), low: Math.min(...v), high: Math.max(...v), want } : { n: 0, want };
  };
  const parts = {
    'first second': part(rows.filter((r) => r.t >= moving && r.t < moving + 1), [20, 28]),
    cruising: part(cruise, [7, 10]),
    'out of the corner': part(rows.filter((r) => r.t >= outOf && r.t < outOf + 0.7), [14, 18]),
  };
  const all = Object.values(parts);
  // Half a degree is less than anybody can see.
  return { parts, ok: all.some((p) => !p.n) ? null : all.every((p) => p.mean > p.want[0] - 0.5 && p.mean < p.want[1] + 0.5) };
}

/**
 * Two runs that differ only in where a hand touches the ground or a limb meets stone, by less than `near` metres: the largest such distance and how many. Both places come from the drawn body, and
 * the rehearsal draws nothing. The way the stone faces there (`normal`, only for dust and sound) may turn by up to 5 degrees. Anything else, a time, a limb or any other event too, gives null.
 */
const DRAWN = new Set(['handContact', 'struck']);
export function touchesOnly(a, b, near = 0.02) {
  const bare = (e) => JSON.stringify({ ...e, data: { ...e.data, position: 0, normal: 0 } }), unit = (v) => { const l = Math.hypot(v.x, v.y, v.z); return [v.x / l, v.y / l, v.z / l]; };
  if (JSON.stringify(a.states) !== JSON.stringify(b.states) || a.events.length !== b.events.length) return null;
  let most = 0, count = 0;
  for (let i = 0; i < a.events.length; i++) {
    const x = a.events[i], y = b.events[i];
    if (JSON.stringify(x) === JSON.stringify(y)) continue;
    const p = x.data?.position, q = y.data?.position;
    if (!DRAWN.has(x.type) || !p || !q || bare(x) !== bare(y) || !x.data.normal !== !y.data.normal) return null;
    if (x.data.normal) { const u = unit(x.data.normal), v = unit(y.data.normal); if (!(u[0] * v[0] + u[1] * v[1] + u[2] * v[2] > Math.cos((5 * Math.PI) / 180))) return null; }
    const far = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
    if (!(far < near)) return null;
    most = Math.max(most, far); count++;
  }
  return { most, count };
}

/**
 * Two runs that should be one: what differs first, and when. `states` are rows of named values with their step, `events` the engine's log.
 * Both runs hold every value bit for bit, so there is no tolerance.
 */
export function firstDifference(a, b, names = ['rehearsed', 'filmed']) {
  const found = [], at = (step) => `${(step / 120).toFixed(3)} s`;
  const n = Math.min(a.states.length, b.states.length);
  for (let i = 0; i < n; i++) {
    const p = a.states[i], q = b.states[i], keys = Object.keys(p).filter((k) => p[k] !== q[k]);
    if (!keys.length) continue;
    found.push({ time: p.step / 120, text: p.step !== q.step ? `state ${i} is step ${p.step} ${names[0]} and ${q.step} ${names[1]}`
      : `from ${at(p.step)} (or up to 0.1 s before) these values differ: ${keys.map((k) => `${k} ${p[k]} ${names[0]}, ${q[k]} ${names[1]}`).join('; ')}` });
    break;
  }
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const say = (x) => (x ? `${x.type} at ${x.time.toFixed(4)} s ${JSON.stringify(x.data ?? null).slice(0, 200)}` : 'nothing more');
  for (let i = 0; i < Math.max(a.events.length, b.events.length); i++) {
    if (same(a.events[i], b.events[i])) continue;
    found.push({ time: Math.min(a.events[i]?.time ?? Infinity, b.events[i]?.time ?? Infinity), text: `event ${i} differs first: ${say(a.events[i])} ${names[0]}, ${say(b.events[i])} ${names[1]}` });
    break;
  }
  if (!found.length && a.states.length !== b.states.length) return `${a.states.length} states ${names[0]}, ${b.states.length} ${names[1]}, all the same as far as both go`;
  return found.length ? found.sort((x, y) => x.time - y.time).map((f) => f.text).join('. ') : 'Every tenth of a second and every event is the same, so it differs for less than 0.1 s somewhere between';
}

/** The largest distance between two runs at the same second, m. Infinity if one is shorter than the other. */
export function movedFrom(old, now) {
  if (!old?.length || old.length !== now?.length) return Infinity;
  return old.reduce((most, [t, d], i) => (Math.abs(now[i][0] - t) > 1e-6 ? Infinity : Math.max(most, Math.abs(now[i][1] - d))), 0);
}
