import { BoxGeometry, Group, InstancedMesh, type Material, Matrix4, Mesh, Vector3 } from 'three';
import type { BlockId, CrossingId, GameContext, HatchSpot, PieceLayout, StreetLayout, StreetModule, StreetPiece } from '../../contracts';

// First guesses, replaced by O3's survey.
const KERB = 4.3, FRONT = 9.15, STEP = 0.15;
const hatches = (length: number): HatchSpot[] => Array.from({ length: Math.floor(length / 24) }, (_, i) => ({ name: `hatch ${i}`, at: 14 + i * 24, x: i % 2 ? FRONT : -FRONT, y: [3.1, 6.9, 10.6][i % 3]!, side: i % 2 ? 'right' as const : 'left' as const, width: 1.4, height: 1.8 }));
const block = (length: number): PieceLayout => ({ length, rise: 0, kerb: { left: -KERB, right: KERB }, fronts: { left: -FRONT, right: FRONT }, hatches: hatches(length), anchors: [] });
const crossing = (length: number): PieceLayout => ({ length, rise: 0, kerb: { left: -KERB, right: KERB }, fronts: { left: -FRONT, right: FRONT }, hatches: [], anchors: [] });
const layout: StreetLayout = { blocks: { canalGrand: block(128), broomeSpring: block(120) }, crossings: { grand: crossing(18), spring: crossing(18) } };

/** Boxes in the size of the real thing. */
export const street = (): StreetModule => {
  let ctx: GameContext;
  let road: Material, pave: Material, wall: Material, dark: Material, lit: Material;
  const cube = new BoxGeometry(1, 1, 1);
  const box = (m: Material, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const o = new Mesh(cube, m);
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    return o;
  };
  const build = (p: StreetPiece): Group => {
    const g = new Group(), { length: n } = p, wide = p.crossing ? 120 : 2 * KERB;
    g.name = p.block ?? p.crossing ?? '';
    g.add(box(road, 0, -0.1, -n / 2, wide, 0.2, n));
    if (p.crossing) return g;
    for (const s of [-1, 1]) {
      g.add(box(pave, s * (KERB + FRONT) / 2, STEP / 2 - 0.1, -n / 2, FRONT - KERB, STEP + 0.2, n));
      const places: Matrix4[] = [], glow: Matrix4[] = [];
      for (let at = 0, i = 0; at < n - 1; i++) {
        const w = Math.min(n - at, 7.6 * (1 + (i * 7 + (s > 0 ? 3 : 0)) % 3 * 0.5)), h = 17 + ((i * 5 + (s > 0 ? 1 : 0)) % 4) * 2.4;
        g.add(box(wall, s * (FRONT + 6), h / 2, -(at + w / 2), 12, h, w - 0.05));
        const bays = Math.max(2, Math.round(w / 1.9));
        for (let f = 0; f * 3.8 + 3.4 < h; f++) for (let b = 0; b < bays; b++) {
          const m = new Matrix4().makeScale(0.1, f ? 2.3 : 2.8, (w / bays) * 0.68).setPosition(s * (FRONT - 0.01), f * 3.8 + 1.9, -(at + ((b + 0.5) * w) / bays));
          ((f * 3 + b * 7 + i * 5) % (f ? 4 : 2) === 0 ? glow : places).push(m);
        }
        at += w;
      }
      for (const [list, m] of [[places, dark], [glow, lit]] as const) {
        const mesh = new InstancedMesh(cube, m, list.length);
        list.forEach((x, i) => mesh.setMatrixAt(i, x));
        mesh.name = m === lit ? 'lit windows' : 'dark windows';
        g.add(mesh);
      }
    }
    return g;
  };
  const kept = new Map<string, Group[]>(), used = new Map<number, Group>();
  const pieceOf = (z: number) => ctx.pieces.find((p) => { const at = p.entry.elements[14]! - z; return at >= 0 && at < p.length; });
  return {
    name: 'street', layout, dispose() {},
    async init(c) {
      ctx = c;
      const get = (key: string, color: number, id: 'asphalt' | 'pavement' | 'castIron' | 'glass' | 'emitter') => c.materials.get({ key: `grey.${key}`, id, params: { color }, instanced: false });
      road = get('road', 0x3b3f45, 'asphalt');
      pave = get('pave', 0x6c6f73, 'pavement');
      wall = get('wall', 0x8d8a83, 'castIron');
      dark = get('dark', 0x1b222c, 'glass');
      lit = get('lit', 0xffb566, 'emitter');
    },
    /** The same meshes come back at another place. */
    async prepare(p) {
      const name = (p.block ?? p.crossing) as BlockId | CrossingId;
      const g = kept.get(name)?.pop() ?? build(p);
      used.set(p.id, g);
      return g;
    },
    release(id) {
      const g = used.get(id);
      if (!g) return;
      used.delete(id);
      kept.set(g.name, [...(kept.get(g.name) ?? []), g]);
    },
    query: {
      ground(x, z, out) {
        const p = pieceOf(z), high = p?.block && Math.abs(x) > KERB;
        if (!p || (!p.crossing && Math.abs(x) > FRONT)) return false;
        out.height = p.entry.elements[13]! + (high ? STEP : 0);
        out.normal.set(0, 1, 0);
        out.surface = high ? 'pavement' : 'asphalt';
        out.wetness = 1;
        out.waterDepth = 0;
        return true;
      },
      roadHeight(distance) {
        const p = ctx.pieces.find((q) => distance >= q.startDistance && distance < q.startDistance + q.length) ?? ctx.pieces[0];
        return p ? p.entry.elements[13]! : 0;
      },
      solids: (() => { const none: never[] = []; return () => none; })(),
    },
  };
};
export const start = new Vector3();
