import { BufferAttribute, BufferGeometry, Color, Group, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { HazardKind } from '../../contracts';
import { markings } from './paving';
import { RAMPS, radiusOf, type Spot2, blockFloor, crossingAt, crossingFloor, groundMap, lowAt, waterAt } from './ground';
// @ts-expect-error: the project has no types for node
import { readFileSync } from 'node:fs';
import { layoutOf } from './layout';
import { PARTS, entryOf, houses } from './house';
import { ROOMS, furnish } from './rooms';
import { darkOnes, isDark, roomOf, usesOf } from './windows';
import { create } from './index';
import { Thin } from './thin';
import { BLOCKS, CROSSINGS, STREET, bayEdges, landingOf, profile } from './survey';

const spot = (): Spot2 => ({ height: 0, surface: 'asphalt' });
describe('survey', () => {
  it('fills both sides of each block from corner to corner', () => {
    for (const b of Object.values(BLOCKS)) for (const side of ['left', 'right'] as const) {
      const row = b.lots.filter((l) => l.side === side), last = row[row.length - 1]!;
      expect(last.at + last.width).toBeCloseTo(b.length, 1);
      for (const l of row) {
        expect(l.storeys.reduce((a, c) => a + c, 0)).toBeLessThan(l.height);
        expect(l.groups.reduce((a, c) => a + c, 0)).toBe(l.bays);
      }
    }
  });
});
describe('layout', () => {
  const { layout } = create();
  it('has windows on both sides and in reach, 4 at least in each half of a block', () => {
    for (const b of Object.values(layout.blocks)) for (const half of [0, 1]) {
      const list = b.hatches.filter((h) => (h.at >= b.length / 2) === !!half);
      expect(list.length).toBeGreaterThanOrEqual(4);
      expect(new Set(list.map((h) => h.side)).size).toBe(2);
      for (const h of b.hatches) { expect(h.y).toBeGreaterThan(2.5); expect(h.y).toBeLessThan(12.6); expect(h.width).toBeGreaterThan(0.6); }
    }
  });
  it('says where light comes from: lamps over the pavement or the kerb, bright shops in the fronts', () => {
    for (const b of Object.values(layout.blocks)) {
      const lamps = b.lights!.filter((l) => l.kind === 'lamp'), shops = b.lights!.filter((l) => l.kind === 'shop');
      expect(lamps.length).toBeGreaterThanOrEqual(4); expect(shops.length).toBeGreaterThan(4);
      for (const l of lamps) { expect(l.y).toBeGreaterThan(3.5); expect(Math.abs(l.x)).toBeGreaterThan(2.4); expect(Math.abs(l.x)).toBeLessThan(5.6); }
      for (const l of shops) { expect(Math.abs(l.x)).toBe(STREET.front); expect(l.width).toBeGreaterThan(1); }
    }
  });
  it('holds every kind that needs it within 8 m of any place', () => {
    const kinds: HazardKind[] = ['hoist', 'gondola', 'scaffoldPole', 'hangingSign', 'awning', 'tailLift'];
    for (const b of Object.values(layout.blocks)) for (const kind of kinds) for (let at = 12; at < b.length - 12; at += 1) {
      expect(b.anchors.some((a) => a.for.includes(kind) && Math.abs(a.at - at) < 8), `${kind} at ${at}`).toBe(true);
    }
    for (const [id, b] of Object.entries(layout.blocks)) for (const a of b.anchors) if (a.for.some((k) => k === 'hoist')) {
      const lot = BLOCKS[id as 'canalGrand'].lots.find((l) => a.name.startsWith(`${l.id} `) && l.side === a.side)!;
      if (lot.escape) { const e = bayEdges(lot); expect(a.at > lot.at + e[lot.escape[1] - 1]![1] || a.at < lot.at + e[lot.escape[0]]![0], a.name).toBe(true); }
    }
    for (const c of Object.values(layout.crossings)) expect(c.anchors.length).toBeGreaterThan(0);
    for (const b of Object.values(layout.blocks)) for (const a of b.anchors) if (a.for.includes('hoist')) { expect(a.y).toBeGreaterThanOrEqual(15); expect(a.y).toBeLessThanOrEqual(19); }
  });
});
describe('ground', () => {
  it('meets at the joint of block and crossing', () => {
    for (const id of ['grand', 'spring'] as const) for (const d of [0, CROSSINGS[id].length]) for (let x = -7.6; x <= 7.6; x += 0.1) {
      const s = spot();
      expect(crossingAt(id, x, d, s)).toBe(true);
      expect(s.height, `${id} ${d} ${x}`).toBeCloseTo(profile(x), 4);
    }
  });
  it('paints the crossings on top of the asphalt, every face upwards', () => {
    for (const id of ['grand', 'spring'] as const) {
      const g = markings(id).geometry(), p = g.getAttribute('position'), n = g.getAttribute('normal'), s = spot();
      let plates = 0;
      expect(g.index!.count / 3).toBeLessThan(16_000);
      for (let i = 0; i < p.count; i++) {
        crossingAt(id, p.getX(i), Math.min(CROSSINGS[id].length - 1e-3, Math.max(1e-3, -p.getZ(i))), s);
        expect(n.getY(i)).toBeGreaterThan(0.6); if (s.surface !== 'asphalt') plates++;
        expect(p.getY(i) - s.height).toBeGreaterThan(0); expect(p.getY(i) - s.height).toBeLessThan(0.025);
      }
      // Only the plates of domes in the eight ramps lie on the pavement.
      expect(plates).toBeGreaterThan(8 * 4 * 6); expect(plates).toBeLessThanOrEqual(8 * 4 * (6 + 55));
    }
  });
  it('comes down to the road at eight ramps, no steeper than 1 in 8, and stays a kerb between them', () => {
    for (const id of ['grand', 'spring'] as const) {
      const r = radiusOf(id), p = CROSSINGS[id].pavement, s = spot(), at = (a: number, t: number) => { crossingAt(id, STREET.kerb + r - (r - t) * Math.cos(a), p - r + (r - t) * Math.sin(a), s); return s.height; };
      for (const a of RAMPS.at) { expect(at(a, 0.02) + STREET.crown).toBeLessThan(0.03); for (let t = 0.2; t < RAMPS.back; t += 0.1) expect((at(a, t + 0.1) - at(a, t)) / 0.1).toBeLessThan(1 / 8); }
      expect(at((RAMPS.at[0] + RAMPS.at[1]) / 2, 0.02) + STREET.crown).toBeGreaterThan(0.08);
    }
  });
  it('draws the crossing where the numbers say it is', () => {
    const g = crossingFloor('grand').get('road')!.geometry(), p = g.getAttribute('position'), s = spot();
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 60) {
      crossingAt('grand', p.getX(i) * 0.9999, Math.min(CROSSINGS.grand.length, Math.max(0, -p.getZ(i))), s);
      if (s.surface === 'asphalt') expect(p.getY(i)).toBeCloseTo(s.height, 2);
    }
  });
});
describe('water', () => {
  it('stands in a tenth of the road at most, never deeper than 2.5 cm, and somewhere in each half', () => {
    for (const id of ['canalGrand', 'broomeSpring'] as const) for (const half of [0, 1]) {
      let wet = 0, all = 0;
      for (let d = half * 70; d < half * 70 + 70; d += 0.25) for (let x = -7.5; x < 7.5; x += 0.25) { const w = waterAt(lowAt(id, x, d)); all++; if (w > 0.002) wet++; expect(w).toBeLessThanOrEqual(0.025); }
      expect(wet / all).toBeGreaterThan(0.004);
      expect(wet / all).toBeLessThan(0.1);
    }
  });
});
describe('the puddle of the first run', () => {
  it('lies before the lit shops of 28-30, 1 to 2.1 cm deep in the middle and 3 m wide', () => {
    for (let d = 98.4; d <= 100.6; d += 0.2) for (let x = -0.7; x <= 0.7; x += 0.2) { const w = waterAt(lowAt('canalGrand', x, d)); expect(w, `${d} ${x}`).toBeGreaterThan(0.005); expect(w).toBeLessThan(0.0215); }
    const wet = (x: number, d: number) => waterAt(lowAt('canalGrand', x, d)) > 0.002;
    let wide = 0, long = 0;
    for (let x = -3; x < 3; x += 0.05) if (wet(x, 99.5)) wide += 0.05;
    for (let d = 95; d < 104; d += 0.05) if (wet(0, d)) long += 0.05;
    expect(wide).toBeGreaterThan(2.6); expect(wide).toBeLessThan(4.2); expect(long).toBeGreaterThan(3.2); expect(long).toBeLessThan(5.4);
  });
});
describe('faces', () => {
  it('of road, kerb and pavement look up or towards the road', () => {
    for (const floor of [blockFloor(20), crossingFloor('grand'), crossingFloor('spring')]) for (const [name, s] of floor) {
      const g = s.geometry(), n = g.getAttribute('normal'), p = g.getAttribute('position'), index = g.index!;
      for (let i = 0; i < n.count; i++) expect(n.getY(i), name).toBeGreaterThan(-0.01);
      // The winding has to agree with the normal, or the card leaves the face out.
      for (let t = 0; t < index.count; t += 3) {
        const [a, b, c] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)] as const;
        const e = [p.getX(b) - p.getX(a), p.getY(b) - p.getY(a), p.getZ(b) - p.getZ(a)] as const, f = [p.getX(c) - p.getX(a), p.getY(c) - p.getY(a), p.getZ(c) - p.getZ(a)] as const;
        expect((e[1] * f[2] - e[2] * f[1]) * n.getX(a) + (e[2] * f[0] - e[0] * f[2]) * n.getY(a) + (e[0] * f[1] - e[1] * f[0]) * n.getZ(a)).toBeGreaterThan(-1e-6);
      }
    }
  });
});
describe('ledges', () => {
  it('lie where the fronts have them, sorted, and an awning never without its shop', () => {
    for (const id of ['canalGrand', 'broomeSpring'] as const) {
      const { ledges = [], length } = layoutOf().blocks[id];
      expect(ledges.length).toBeGreaterThan(40);
      ledges.forEach((l, i) => {
        if (i) expect(l.at).toBeGreaterThanOrEqual(ledges[i - 1]!.at);
        expect(l.at - l.width / 2).toBeGreaterThan(-0.2); expect(l.at + l.width / 2).toBeLessThan(length + 0.2); expect(Math.abs(l.x)).toBeCloseTo(STREET.front, 5);
        expect(l.y).toBeGreaterThan(2.2); expect(l.out).toBeLessThan(1.3);
      });
      // Landings hang over the pavement in the mesh of the houses too: iron at that height, that far out.
      const p = houses(id).sheets.get('steel')!.geometry().getAttribute('position');
      for (const l of ledges.filter((q) => q.kind === 'landing').slice(0, 6)) {
        let hit = false;
        for (let i = 0; i < p.count && !hit; i++) hit = Math.abs(-p.getZ(i) - l.at) < l.width / 2 + 0.01 && Math.abs(p.getY(i) - l.y) < 0.02 && Math.abs(Math.abs(l.x) - Math.abs(p.getX(i)) - l.out) < 0.02 && Math.sign(p.getX(i)) === Math.sign(l.x);
        expect(hit, `${l.at}`).toBe(true);
      }
    }
  });
});
describe('houses', () => {
  it('stand on their building lines and stay light', () => {
    for (const id of ['canalGrand', 'broomeSpring'] as const) {
      let triangles = 0;
      const heap = houses(id);
      for (const [name, s] of heap.sheets) {
        const g = s.geometry(), p = g.getAttribute('position');
        triangles += g.index!.count / 3;
        let whole = true, nearest = Infinity; // one question for a million corners is quicker than a million questions
        for (let i = 0; i < p.count; i++) {
          whole &&= Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i));
          // Steps reach furthest, cornices next. Nothing hangs over the road. What lies flat on road and pavement (covers, leaves) ends below 0.15 m.
          if (p.getY(i) > 0.15 && -p.getZ(i) > 0.1 && -p.getZ(i) < BLOCKS[id].length - 0.1) nearest = Math.min(nearest, Math.abs(p.getX(i)));
        }
        expect(whole, name).toBe(true); expect(nearest, name).toBeGreaterThan(STREET.kerb + 0.4);
      }
      const file = readFileSync('public/street/rooms.bin'), inside = furnish(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), heap.rooms, heap.blinds, false);
      // The small goods of one stretch of four are drawn at a time.
      const big = inside!.userData['big'] as number; triangles += (big + (inside!.index!.count - big) / 4) / 3;
      expect(triangles).toBeLessThan(600_000); // three of four stretches are fine at once; share.mjs says what is in view (limit 1.2 M)
    }
  });
});
describe('windows', () => {
  const both = ['canalGrand', 'broomeSpring'] as const;
  it('each have one use, on every storey', () => {
    for (const id of both) for (const lot of BLOCKS[id].lots) lot.storeys.forEach((_, s) => { let next = 0; for (const u of usesOf(lot, s)) { expect(u.first, `${lot.id} ${s}`).toBe(next); next = u.last + 1; } expect(next, `${lot.id} ${s}`).toBe(lot.bays); });
  });
  it('are bright beside dark: five kinds of rooms at metre 60 to 140, a third of the ground floors dark at least, each house a way in', () => {
    const kinds = new Set<string>(); let dark = 0, all = 0;
    for (const lot of BLOCKS.canalGrand.lots) {
      if (lot.id === '28-30') continue;
      const ground = usesOf(lot, 0), edges = bayEdges(lot);
      expect(ground.some((u) => u.what === 'door' || (roomOf(u.what) && entryOf(lot, u) >= 0)), lot.id).toBe(true);
      for (const u of ground) for (let i = u.first; i <= u.last; i++) { const at = lot.at + edges[i]![0]; if (at < 60 || at > 140) continue; all++; if (isDark(u.what)) dark++; }
      lot.storeys.forEach((_, s) => { for (const u of usesOf(lot, s)) { const at = lot.at + edges[u.first]![0]; if (at > 60 && at < 140 && roomOf(u.what)) kinds.add(u.what.replace('_dim', '')); } });
    }
    expect(kinds.size).toBeGreaterThanOrEqual(5);
    expect(dark / all).toBeGreaterThan(0.33);
    expect(dark / all).toBeLessThan(0.7);
  });
  it('open for the courier only where it is dark, at least once in 15 m on the right', () => {
    const { layout } = create();
    for (const id of both) {
      const free = darkOnes(BLOCKS[id].lots), b = layout.blocks[id];
      for (const h of b.hatches) expect(free.some((o) => o.lot.side === h.side && Math.abs(o.at - h.at) < 0.01 && Math.abs(o.y - h.y) < o.height / 2), h.name).toBe(true);
      if (id === 'canalGrand') expect(b.hatches.some((h) => h.name === '36 floor 2 window 6' && h.side === 'right')).toBe(true);
      const right = b.hatches.filter((h) => h.side === 'right').map((h) => h.at);
      for (let i = 1; i < right.length; i++) expect(right[i]! - right[i - 1]!, `${id} after ${right[i - 1]}`).toBeLessThan(15.5);
      expect(right[0]).toBeLessThan(15.5);
      expect(b.length - right[right.length - 1]!).toBeLessThan(15.5);
    }
  });
});
describe('rooms', () => {
  const file = readFileSync('public/street/rooms.bin'), data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  it('lie behind their windows, look inwards and stay inside their picture', () => {
    for (const id of ['canalGrand', 'broomeSpring'] as const) {
      const heap = houses(id), meshes = furnish(data, heap.rooms, heap.blinds, false);
      {
        const g = meshes!, p = g.getAttribute('position'), uv = g.getAttribute('uv');
        let nearest = Infinity, low = Infinity, high = -Infinity;
        // Below the foot of the fronts, 0.13 m, only the light in the pavement glass is allowed before them.
        for (let i = 0; i < p.count; i++) { if (p.getY(i) > 0.14) nearest = Math.min(nearest, Math.abs(p.getX(i))); low = Math.min(low, uv.getX(i), uv.getY(i)); high = Math.max(high, uv.getX(i), uv.getY(i)); }
        expect(nearest - STREET.front, 'behind the front').toBeGreaterThan(-0.36); expect(low).toBeGreaterThanOrEqual(0); expect(high).toBeLessThanOrEqual(1);
      }
    }
  });
  it('are the same behind the model of 72-76 as in its plain house, behind its glass, and leave the rest of the block alone', () => {
    const lot = BLOCKS.broomeSpring.lots.find((l) => l.id === '72-76')!, at = (h: ReturnType<typeof houses>) => h.rooms.map((r) => `${r.room} ${r.frame.x} ${(r.u0 - r.frame.z).toFixed(1)} ${r.y0.toFixed(1)}`).sort();
    const plain = houses('broomeSpring'), model = houses('broomeSpring', new Set(['72-76']));
    expect(at(model)).toEqual(at(plain));
    for (const r of model.rooms) if (r.frame.x > 0 && Math.abs(r.frame.z + lot.at) < 0.01 && !r.frame.ux) expect(r.near, r.room).toBeLessThan(-0.55);
    // The walls of the plain house are gone, nothing else.
    const size = (h: ReturnType<typeof houses>) => h.sheets.get('castIron')!.numbers().index.length;
    expect(size(model)).toBeLessThan(size(plain)); expect(size(model)).toBeGreaterThan(size(plain) * 0.7);
  });
  it('show their floor to who stands in the street, both ways round', () => {
    for (const x of [7.62, -7.62]) for (const flip of [false, true]) {
      const frame = { x, z: 0, ux: 0, uz: -1, ox: -Math.sign(x), oz: 0 };
      const g = furnish(data, [{ room: 'gallery', frame, u0: 0, u1: 6, y0: 0, y1: 4.4, near: 0, deep: 6.6, flip, simple: false }], [], false)!, p = g.getAttribute('position'), index = g.index!;
      let up = 0, down = 0;
      for (let t = 0; t < index.count; t += 3) {
        const [a, b, c] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)] as const;
        if (Math.max(p.getY(a), p.getY(b), p.getY(c)) > 0.02) continue;
        const n = (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a));
        if (n > 0) up += n; else down -= n;
      }
      expect(up).toBeGreaterThan(20);
      expect(down).toBeLessThan(up * 0.1);
    }
  });
  it('are of at least twelve kinds, and no lit shop has one of its kind within 40 m, over the crossings too', () => {
    const ring = [0, BLOCKS.canalGrand.length + CROSSINGS.grand.length], long = ring[1]! + BLOCKS.broomeSpring.length + CROSSINGS.spring.length, kinds = new Set<string>(), lit: Array<readonly [string, number, string]> = [];
    (['canalGrand', 'broomeSpring'] as const).forEach((id, i) => { for (const l of BLOCKS[id].lots) for (let f = 0; f < l.storeys.length; f++) for (const u of usesOf(l, f)) {
      const e = bayEdges(l), at = ring[i]! + l.at + (e[u.first]![0] + e[u.last]![1]) / 2;
      if (u.what in ROOMS) kinds.add(ROOMS[u.what as keyof typeof ROOMS].shape);
      if (!f && !isDark(u.what)) lit.push([u.what, at, l.id]);
    } });
    expect(kinds.size).toBeGreaterThanOrEqual(12); expect(lit.length).toBeGreaterThan(22);
    for (const a of lit) for (const b of lit) if (a !== b && a[0] === b[0]) { const d = Math.abs(a[1] - b[1]); expect(Math.min(d, long - d), `${a[0]} in ${a[2]} and ${b[2]}`).toBeGreaterThan(40); }
  });
  it('differ by ten times in brightness', () => { const all = Object.values(ROOMS).map((r) => r.nits); expect(Math.max(...all) / Math.min(...all)).toBeGreaterThan(10); });
});
describe('the corners at Grand', () => {
  it('are two houses for the eye, though they were built alike', () => {
    const of = (id: string) => BLOCKS.broomeSpring.lots.find((l) => l.id === id)!, bright = (c: number) => 0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255), a = of('55'), b = of('56');
    expect(bright(b.color) - bright(a.color)).toBeGreaterThan(40);
    // Light stone on dark brick there, dark stone on light brick here.
    expect(bright(a.trim)).toBeGreaterThan(bright(a.color)); expect(bright(b.trim)).toBeLessThan(bright(b.color));
  });
  it('carry the landings of 36 under its sills, with their braces above the windows below', () => {
    const lot = BLOCKS.canalGrand.lots.find((l) => l.id === '36')!;
    for (let f = 1; f < lot.storeys.length; f++) { expect(landingOf(lot, f)).toBeLessThan(lot.levels![f]![0]); expect(landingOf(lot, f) - 0.66).toBeGreaterThan(lot.levels![f - 1]![1] + 0.37); }
  });
  it('give the asphalt that reaches out of a block the light of its end', () => {
    const at: [number, number] = [0, 0], end: [number, number] = [0, 0], { length } = BLOCKS.canalGrand;
    for (const [d, e] of [[-0.25, 0], [length + 0.25, length]] as const) { groundMap(1, d, d, length, at); groundMap(1, e, e, length, end); expect(at[0]).toBeCloseTo(end[0], 6); expect(at[1]).toBeCloseTo(end[1], 6); expect(at[1]).toBeGreaterThan(0); expect(at[1]).toBeLessThan(1); }
  });
});
describe('pavement glass', () => {
  it('lies on the pavement, looks up, shows whole panels, and light comes up through lenses only', () => {
    for (const id of ['canalGrand', 'broomeSpring'] as const) {
      const heap = houses(id), g = heap.sheets.get('vault')!.geometry(), p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv');
      expect(p.count / 4).toBeGreaterThan(12);
      for (let i = 0; i < p.count; i += 4) {
        const at = [0, 1, 2, 3].map((k) => i + k), xs = at.map((k) => Math.abs(p.getX(k))), us = at.map((k) => uv.getX(k)), vs = at.map((k) => uv.getY(k));
        expect(Math.min(...xs)).toBeGreaterThan(STREET.kerb + 0.3); expect(Math.max(...xs)).toBeLessThan(STREET.front); expect(n.getY(i)).toBeGreaterThan(0.99);
        expect(Math.max(...us) - Math.min(...us)).toBeCloseTo(0.5); expect(Math.max(...vs) - Math.min(...vs)).toBeCloseTo(0.25);
        for (const k of at) expect(p.getY(k) - profile(p.getX(k))).toBeLessThan(0.03);
      }
      // Somebody has a lamp on below, in the first block before two houses at least.
      if (id === 'canalGrand') expect(heap.blinds.filter((b) => b.corners).length).toBeGreaterThan(200);
      for (const b of heap.blinds) if (b.corners) for (const [, y] of b.corners) { expect(y).toBeGreaterThan(0.05); expect(y).toBeLessThan(0.14); }
    }
  });
});
describe('covers', () => {
  it('lie in the road and look up', () => {
    for (const coarse of [false, true]) {
      const g = houses('canalGrand', new Set(), coarse).sheets.get('steel')!.geometry(), p = g.getAttribute('position'), n = g.getAttribute('normal');
      let seen = 0, up = Infinity, high = -Infinity;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < STREET.kerb) { seen++; up = Math.min(up, n.getY(i)); high = Math.max(high, p.getY(i)); }
      expect(up).toBeGreaterThan(-0.01); expect(high).toBeLessThan(0.03);
      expect(seen).toBeGreaterThan(200);
    }
  });
});
describe('coarse houses', () => {
  it('come in stretches that together are the whole block', () => {
    const count = (part: number) => [...houses('canalGrand', new Set(), true, part).sheets.values()].reduce((n, q) => n + q.numbers().index.length, 0);
    let sum = 0;
    for (let i = 0; i < PARTS; i++) { expect(count(i)).toBeGreaterThan(0); sum += count(i); }
    expect(sum).toBe(count(-1));
  });
  it('for far away and the mirror cost three tenths at most and keep the outline', () => {
    const count = (coarse: boolean) => { let n = 0, high = 0; for (const s of houses('canalGrand', new Set(), coarse).sheets.values()) { const g = s.geometry(), p = g.getAttribute('position'); n += g.index!.count / 3; for (let i = 0; i < p.count; i++) high = Math.max(high, p.getY(i)); } return { n, high }; };
    const fine = count(false), rough = count(true);
    expect(rough.n / fine.n).toBeLessThan(0.3);
    expect(Math.abs(rough.high - fine.high)).toBeLessThan(0.05);
  });
});

describe('what Low draws instead', () => {
  /** A square whose corners are packed from -1 to 1, as in the modelled fronts: only its matrix says where it stands. */
  const packed = (name: string, at: number, colour: number): Mesh => {
    const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Int16Array([-32767, -32767, 0, 32767, -32767, 0, 32767, 32767, 0]), 3, true)).setAttribute('color', new BufferAttribute(new Uint8Array(9).fill(colour), 3, true)).setIndex([0, 1, 2]);
    const m = new Mesh(g, new MeshBasicMaterial()); m.name = name; m.matrixAutoUpdate = false; m.matrix = new Matrix4().makeScale(4, 4, 4).setPosition(6, 4, -at);
    return m;
  };
  const block = (): Group => {
    const o = new Group(); o.name = 'canalGrand';
    for (let i = 0; i < PARTS; i++) { const far = new Group(); far.name = `part ${i} far`; far.add(packed('stone', 18 + i * 36, 200)); if (i === 2) far.add(packed('brick', 90, 90)); o.add(far); }
    const front = new Group(); front.name = 'cg_28 far'; front.add(packed('iron', 98, 100), packed('sash', 98, 200), packed('glass', 98, 0)); o.add(front);
    return o;
  };
  const thin = new Thin(), o = block();
  thin.lay(o, new Map([['cg_28', new Color(0.5, 0.5, 0.5)]]));
  it('keeps a front in the picture where it stands, and leaves out what is behind the lens', () => {
    const camera = new PerspectiveCamera(57, 16 / 9, 0.1, 2000); camera.position.set(0, 3, 0); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    thin.look(camera);
    // She is 75 m into the block: the front at 91 to 106 m stands before her, the first stretch behind her.
    const at = new Vector3(0, 0, 75);
    expect(thin.seen('canalGrand', 'cg_28 far', at)).toBe(true);
    expect(thin.seen('canalGrand', 'part 0 far', at)).toBe(false);
    expect(thin.seen('canalGrand', 'part 3 far', at)).toBe(true);
    expect(thin.seen('canalGrand', 'cg_28 far', new Vector3(0, 0, 130))).toBe(false);
  });
  it('draws the far stretches as one, each copy with a range of its own', () => {
    const rest = o.getObjectByName('rest')!, copy = o.clone(); thin.part(copy);
    const other = copy.getObjectByName('rest')!, range = (r: typeof rest, name: string) => { const m = r.getObjectByName(name) as Mesh; return m.visible ? [m.geometry.drawRange.start, m.geometry.drawRange.count] : null; };
    thin.show(rest, 'canalGrand', 1); thin.show(other, 'canalGrand', 3);
    expect([range(rest, 'stone'), range(rest, 'brick'), range(other, 'stone'), range(other, 'brick')]).toEqual([[3, 9], [0, 3], [9, 3], null]);
    thin.show(rest, 'canalGrand', PARTS); expect(rest.visible).toBe(false);
  });
  it('paints sashes in the colour they had on the paint of the iron', () => {
    const whole = o.getObjectByName('whole') as Mesh, c = whole.geometry.getAttribute('color');
    expect([c.getX(0), c.getX(3)].map((x) => Math.round(x * 510) / 2)).toEqual([100, 255]); // 200 / 0.5 is more than there is
  });
});
