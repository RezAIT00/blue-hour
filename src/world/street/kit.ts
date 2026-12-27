/**
 * What makes one iron front differ from the next: blocks, panels or grooves on its end piers, round, fluted or square shafts, four kinds of capital, a rose or a
 * diamond over each column, a curled block at both ends of every belt, a knob on the cornice. Shapes as in the photographs of the street, which house has which
 * is chosen so that no two neighbours are alike. All of it goes into the meshes of house.ts, no draw more, and only near ones get it. Owner: O3.
 */
import type { Sheet } from './sheet';

export interface Kit {
  readonly ends: 'quoins' | 'panels' | 'flutes';
  readonly shaft: 'round' | 'fluted' | 'square';
  readonly cap: 'leaves' | 'ring' | 'scrolls' | 'block';
  readonly boss: 'rose' | 'diamond' | 'none';
  readonly ear: boolean;
  readonly knob: 'ball' | 'point' | 'none';
  /** A paint of their own for the shafts and for capitals and feet. */
  readonly two?: readonly [number, number];
}
const kit = (ends: Kit['ends'], shaft: Kit['shaft'], cap: Kit['cap'], boss: Kit['boss'], ear: boolean, knob: Kit['knob'], two?: Kit['two']): Kit => ({ ends, shaft, cap, boss, ear, knob, ...(two ? { two } : {}) });
const KITS: Readonly<Record<string, Kit>> = {
  // Canal to Grand, right, then left.
  '8': kit('panels', 'round', 'ring', 'rose', true, 'none'), '10-14': kit('quoins', 'fluted', 'leaves', 'none', true, 'ball'), '16': kit('flutes', 'round', 'scrolls', 'diamond', false, 'none'),
  '18': kit('panels', 'square', 'block', 'rose', true, 'point'), '20-26': kit('flutes', 'square', 'scrolls', 'diamond', true, 'none'), '32': kit('quoins', 'round', 'ring', 'rose', true, 'point'), '34': kit('panels', 'fluted', 'leaves', 'rose', true, 'ball'),
  '1-13': kit('panels', 'square', 'block', 'none', false, 'none'), '15-17': kit('panels', 'round', 'leaves', 'rose', true, 'point', [0x6d7881, 0x86675a]), '19-21': kit('quoins', 'round', 'ring', 'none', true, 'none'), '23-25': kit('flutes', 'fluted', 'leaves', 'rose', true, 'point'),
  '27': kit('panels', 'round', 'block', 'none', false, 'none'), '29': kit('quoins', 'square', 'scrolls', 'diamond', true, 'ball'), '31': kit('panels', 'fluted', 'leaves', 'rose', true, 'none'), '33': kit('quoins', 'round', 'scrolls', 'diamond', true, 'ball'),
  // Broome to Spring.
  '58-60': kit('panels', 'round', 'leaves', 'diamond', true, 'point'), '62-64': kit('quoins', 'fluted', 'scrolls', 'rose', true, 'ball'), '66-68': kit('flutes', 'round', 'ring', 'rose', true, 'none'), '80-82': kit('quoins', 'square', 'block', 'diamond', true, 'point'),
  '65': kit('quoins', 'round', 'leaves', 'rose', true, 'ball'), '67': kit('panels', 'round', 'ring', 'diamond', true, 'point'), '69-71': kit('flutes', 'fluted', 'leaves', 'none', true, 'none'), '73': kit('quoins', 'square', 'scrolls', 'rose', true, 'ball'),
  '75': kit('panels', 'round', 'block', 'diamond', true, 'none'), '77': kit('flutes', 'round', 'leaves', 'rose', true, 'point', [0x8f979e, 0x5b4a3c]), '81': kit('quoins', 'fluted', 'ring', 'none', true, 'ball'),
};
const PLAIN = kit('panels', 'round', 'ring', 'rose', true, 'none');
export const kitOf = (id: string): Kit => KITS[id.replace(' flank', '')] ?? PLAIN;

/** Blocks with sunken joints, 36 cm high, as if the pier were of cut stone. */
export function quoins(s: Sheet, a: number, b: number, y0: number, y1: number, o: number): void {
  const n = Math.max(1, Math.round((y1 - y0) / 0.36)), h = (y1 - y0) / n, e = 0.022, up = 0.035;
  for (let i = 0; i < n; i++) {
    const p = a + (i % 2 ? 0.05 : 0), q = b - (i % 2 ? 0.05 : 0), y = y0 + i * h + 0.012, t = y0 + (i + 1) * h - 0.012, f = o + up;
    s.face(p + e, q - e, y + e, t - e, f);
    s.quad([p, y, o], [q, y, o], [q - e, y + e, f], [p + e, y + e, f]); s.quad([p + e, t - e, f], [q - e, t - e, f], [q, t, o], [p, t, o]);
    s.quad([p, y, o], [p + e, y + e, f], [p + e, t - e, f], [p, t, o]); s.quad([q - e, y + e, f], [q, y, o], [q, t, o], [q - e, t - e, f]);
  }
}
/** Upright grooves in a flat pier, a hand wide each, between a foot and a neck. */
export function flutes(s: Sheet, a: number, b: number, y0: number, y1: number, o: number): void {
  const n = Math.max(2, Math.round((b - a) / 0.075)), w = (b - a) / n, up = 0.022;
  s.box(a, b, y0, y0 + 0.16, o, o + 0.04); s.box(a, b, y1 - 0.1, y1, o, o + 0.04);
  for (let i = 0; i < n; i++) { const m = a + (i + 0.5) * w; s.quad([m - w / 2, y0 + 0.16, o], [m, y0 + 0.16, o + up], [m, y1 - 0.1, o + up], [m - w / 2, y1 - 0.1, o]); s.quad([m, y0 + 0.16, o + up], [m + w / 2, y0 + 0.16, o], [m + w / 2, y1 - 0.1, o], [m, y1 - 0.1, o + up]); }
}
/** The front half of a fluted shaft: nine grooves with sharp edges between them, slightly thinner above. */
export function fluted(s: Sheet, u: number, o: number, r: number, y0: number, y1: number, thin = 0.86, n = 9): void {
  const at = (k: number, y: number, q: number): [number, number, number] => { const a = Math.PI * (k / (2 * n) - 0.5), d = r * q * (k % 2 ? 0.87 : 1); return [u + Math.sin(a) * d, y, o + Math.cos(a) * d]; };
  for (let k = 0; k < 2 * n; k++) s.quad(at(k, y0, 1), at(k + 1, y0, 1), at(k + 1, y1, thin), at(k, y1, thin));
}
/** A round thing that lies flat on a wall: [radius, out] from the rim to the middle. */
export function disc(s: Sheet, u: number, y: number, o: number, line: ReadonlyArray<readonly [number, number]>, n = 10): void {
  for (let k = 1; k < line.length; k++) {
    const [r0, a] = line[k - 1]!, [r1, b] = line[k]!;
    for (let i = 0; i < n; i++) { const p = (2 * Math.PI * i) / n, q = (2 * Math.PI * (i + 1)) / n; s.quad([u + Math.cos(p) * r0, y + Math.sin(p) * r0, o + a], [u + Math.cos(q) * r0, y + Math.sin(q) * r0, o + a], [u + Math.cos(q) * r1, y + Math.sin(q) * r1, o + b], [u + Math.cos(p) * r1, y + Math.sin(p) * r1, o + b]); }
  }
}
/** A rose of six leaves with a knob, or a pointed diamond in a frame. */
export function boss(s: Sheet, kind: Kit['boss'], u: number, y: number, o: number, r: number): void {
  if (kind === 'none' || r < 0.05) return;
  if (kind === 'diamond') {
    const e = r * 1.15, f = o + 0.055;
    for (const [p, q] of [[[-1, 0], [0, -1]], [[0, -1], [1, 0]], [[1, 0], [0, 1]], [[0, 1], [-1, 0]]] as const) s.quad([u + p[0] * e, y + p[1] * e, o], [u + q[0] * e, y + q[1] * e, o], [u, y, f], [u, y, f]);
    return;
  }
  disc(s, u, y, o, [[r, 0], [r * 0.92, 0.022], [r * 0.78, 0.006]], 8);
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * i) / 3, c = Math.cos(a), d = Math.sin(a), at = (l: number, w: number, up: number): [number, number, number] => [u + c * l - d * w, y + d * l + c * w, o + up];
    s.quad(at(r * 0.12, 0, 0.03), at(r * 0.5, -r * 0.24, 0.014), at(r * 0.78, 0, 0.03), at(r * 0.45, 0, 0.036)); s.quad(at(r * 0.12, 0, 0.03), at(r * 0.45, 0, 0.036), at(r * 0.78, 0, 0.03), at(r * 0.5, r * 0.24, 0.014));
  }
  disc(s, u, y, o, [[r * 0.22, 0.03], [0, 0.058]], 6);
}
/** The curl of a capital or a bracket seen from the front: a drum with a spiral of two steps. */
const curl = (s: Sheet, u: number, y: number, o: number, r: number, deep: number): void => disc(s, u, y, o, [[r, -deep], [r, 0], [r * 0.7, 0.002], [r * 0.6, -0.012], [r * 0.34, 0.01], [0, 0.018]], 8);
/** Neck, leaves or curls, slab: from `y0` to `y1` round a shaft of radius r at u, o. The leaves come from trim.ts. */
export function capital(s: Sheet, cap: Kit['cap'], u: number, o: number, r: number, y0: number, y1: number): void {
  const h = y1 - y0;
  if (cap === 'ring') s.lathe(u, o, [[r, y0], [r * 1.24, y0 + h * 0.12], [r * 1.24, y0 + h * 0.2], [r * 1.02, y0 + h * 0.28], [r * 1.02, y0 + h * 0.5], [r * 1.35, y0 + h * 0.62], [r * 1.6, y0 + h * 0.84], [r * 1.6, y1]], 8);
  else if (cap === 'leaves') s.lathe(u, o, [[r * 1.18, y0], [r * 1.18, y0 + h * 0.08], [r * 0.95, y0 + h * 0.12], [r * 1.05, y0 + h * 0.7], [r * 1.5, y1]], 8);
  else if (cap === 'scrolls') {
    s.lathe(u, o, [[r, y0], [r * 1.16, y0 + h * 0.2], [r * 1.0, y0 + h * 0.32], [r * 1.3, y0 + h * 0.62], [r * 1.3, y0 + h * 0.7]], 8);
    const q = Math.min(h * 0.3, r * 0.62);
    s.box(u - r * 1.35, u + r * 1.35, y1 - q * 0.9, y1, o - r, o + r * 1.16); for (const d of [-1, 1]) curl(s, u + d * r * 1.3, y1 - q, o + r * 1.22, q, r * 1.3);
  } else { s.box(u - r * 1.12, u + r * 1.12, y0, y0 + h * 0.16, o - r, o + r * 1.12); s.box(u - r, u + r, y0 + h * 0.16, y0 + h * 0.55, o - r, o + r); s.box(u - r * 1.22, u + r * 1.22, y0 + h * 0.55, y0 + h * 0.78, o - r, o + r * 1.22); s.box(u - r * 1.45, u + r * 1.45, y0 + h * 0.78, y1, o - r, o + r * 1.45); }
}
/** The curled block at the end of a belt: stands out further than the belt and higher. */
export function ear(s: Sheet, a: number, b: number, y: number, o: number, coarse: boolean): void {
  if (coarse) { s.box(a, b, y - 0.5, y + 0.2, o, o + 0.3); return; }
  s.run(a, b, y, [[0, -0.72], [0.07, -0.66], [0.09, -0.48], [0.17, -0.34], [0.29, -0.24], [0.34, -0.08], [0.34, 0.12], [0.28, 0.2], [0.1, 0.26], [0, 0.26]], o);
  const m = (a + b) / 2, r = Math.min(0.13, (b - a) * 0.36);
  disc(s, m, y + 0.02, o + 0.345, [[r, -0.01], [r * 0.92, 0.03], [r * 0.62, 0.014], [0, 0.045]], 8);
  // Two hanging drops below the curl.
  if (y < 7) for (const d of [-0.28, 0.28]) s.lathe(m + d * (b - a), o + 0.07, [[0.002, y - 0.8], [0.026, y - 0.74], [0.026, y - 0.68], [0.01, y - 0.62]], 4);
}
/** On both ends of the main cornice: a foot, then a ball or a pointed cone. Round about, one sees it from the side. */
export function knob(s: Sheet, kind: Kit['knob'], u: number, y: number, o: number, coarse: boolean): void {
  if (kind === 'none') return;
  s.box(u - 0.2, u + 0.2, y, y + 0.34, o - 0.2, o + 0.2);
  const line: ReadonlyArray<readonly [number, number]> = kind === 'ball' ? [[0.13, 0.34], [0.07, 0.42], [0.15, 0.5], [0.2, 0.62], [0.17, 0.76], [0.06, 0.85], [0, 0.94]] : [[0.17, 0.34], [0.1, 0.42], [0.16, 0.52], [0.13, 0.66], [0.05, 1.0], [0.07, 1.05], [0, 1.2]];
  const n = coarse ? 5 : 10, step = coarse ? 2 : 1;
  for (let k = step; k < line.length; k += step) for (let i = 0; i < n; i++) {
    const [r0, a] = line[k - step]!, [r1, b] = line[k]!, p = (2 * Math.PI * i) / n, q = (2 * Math.PI * (i + 1)) / n;
    s.quad([u + Math.sin(p) * r0, y + a, o + Math.cos(p) * r0], [u + Math.sin(q) * r0, y + a, o + Math.cos(q) * r0], [u + Math.sin(q) * r1, y + b, o + Math.cos(q) * r1], [u + Math.sin(p) * r1, y + b, o + Math.cos(p) * r1]);
  }
}

/** Stone over the windows of the brick houses: a moulding with ears that hang down, a low gable, a flat stone under a cap, or a ring of stones that follows the arch. */
type Hood = 'ears' | 'gable' | 'cap' | 'ring';
const HOODS: Readonly<Record<string, readonly [second: Hood, above: Hood]>> = {
  '2-6': ['cap', 'cap'], '36': ['cap', 'cap'], '56': ['ring', 'ring'], '55': ['ring', 'ring'], '57-63': ['ears', 'cap'], '70': ['ears', 'ring'], '78': ['gable', 'cap'], '79': ['gable', 'ears'], '84-86': ['ears', 'ring'], '83-85': ['cap', 'cap'],
};
export const hoodOf = (id: string, storey: number): Hood => (HOODS[id.replace(' flank', '')] ?? ['cap', 'cap'])[storey === 1 ? 0 : 1];
/** `head`: top of the opening, `curve`: height of its edge at u, `f`: the wall. */
export function hood(s: Sheet, kind: Hood, a: number, b: number, head: number, f: number, curve: ((u: number) => number) | null): void {
  const m = (a + b) / 2;
  if (kind === 'ring' && curve) {
    // Stones of a hand's breadth along the edge, the middle one higher and further out.
    const n = 9, over = 0.05, w = b - a + 2 * over, y = (u: number) => curve(Math.min(b, Math.max(a, u)));
    for (let i = 0; i < n; i++) {
      const u0 = a - over + (w * i) / n + 0.004, u1 = a - over + (w * (i + 1)) / n - 0.004, key = i === (n - 1) / 2, up = key ? 0.34 : 0.24, o = f + (key ? 0.09 : i % 2 ? 0.045 : 0.055), lean = (u: number) => u + ((u - m) / (w / 2)) * 0.07;
      s.quad([u0, y(u0), o], [u1, y(u1), o], [lean(u1), y(u1) + up, o], [lean(u0), y(u0) + up, o]);
      s.quad([lean(u0), y(u0) + up, o], [lean(u1), y(u1) + up, o], [lean(u1), y(u1) + up, f], [lean(u0), y(u0) + up, f]); s.quad([u0, y(u0), f - 0.1], [u1, y(u1), f - 0.1], [u1, y(u1), o], [u0, y(u0), o]);
      s.quad([u0, y(u0), f], [u0, y(u0), o], [lean(u0), y(u0) + up, o], [lean(u0), y(u0) + up, f]); s.quad([u1, y(u1), o], [u1, y(u1), f], [lean(u1), y(u1) + up, f], [lean(u1), y(u1) + up, o]);
    }
    return;
  }
  const l = a - 0.14, r = b + 0.14;
  s.box(l, r, head, head + 0.24, f - 0.02, f + 0.05);
  s.run(l - 0.04, r + 0.04, head + 0.24, [[0.05, 0], [0.09, 0.03], [0.16, 0.06], [0.17, 0.1], [0, 0.13]], f);
  if (kind === 'cap') return;
  for (const [p, q] of [[l, a - 0.02], [b + 0.02, r]] as const) { s.box(p, q, head - 0.34, head, f, f + 0.05); s.box(p + 0.02, q - 0.02, head - 0.42, head - 0.34, f, f + 0.03); }
  if (kind === 'ears') { boss(s, 'diamond', m, head + 0.12, f + 0.05, 0.08); return; }
  // The gable: a field that lies back, two sloping ledges.
  const y0 = head + 0.37, rise = (r - l) * 0.17, top = y0 + rise;
  s.quad([l, y0 - 0.01, f + 0.03], [r, y0 - 0.01, f + 0.03], [m, top, f + 0.03], [m, top, f + 0.03]);
  for (const d of [-1, 1]) {
    const e = d < 0 ? l - 0.05 : r + 0.05, at = (u: number, v: number, o: number): [number, number, number] => [u, v, f + o], go = (p: [number, number, number], q: [number, number, number], t: [number, number, number], w: [number, number, number]) => { if (d < 0) s.quad(p, q, t, w); else s.quad(q, p, w, t); };
    go(at(e, y0, 0.15), at(m, top + 0.02, 0.15), at(m, top + 0.1, 0.17), at(e, y0 + 0.07, 0.17)); go(at(e, y0 + 0.07, 0.17), at(m, top + 0.1, 0.17), at(m, top + 0.12, 0), at(e, y0 + 0.09, 0)); go(at(e, y0, 0), at(m, top + 0.02, 0), at(m, top + 0.02, 0.15), at(e, y0, 0.15));
  }
}
