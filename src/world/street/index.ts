/**
 * Greene Street, two real blocks. survey.ts what was measured, layout.ts what the game plans with, ground.ts road and pavement,
 * house.ts the plain houses, sheet.ts how faces become meshes.
 */
import { BufferAttribute, BufferGeometry, Color, Group, type Material, Matrix4, Mesh, type Object3D, Quaternion, type Texture, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BlockId, CrossingId, GameContext, LoadGroup, MaterialId, SolidShape, StreetModule, StreetPiece, Surface } from '../../contracts';
import { FAR_X, type Floor, GROUND_MAP, type Spot2, blockAt, blockFloor, crossingAt, crossingFloor, groundMap, lowAt, waterAt } from './ground';
import { type Heap, type Stuff, PARTS, TREAD, farEnd, houses, platformsOf } from './house';
import { type Lamp, layoutOf } from './layout';
import { PEAK, furnish } from './rooms';
import type { Sheet } from './sheet';
import { markings, patches, soak } from './paving';
import { BLOCKS, CROSSINGS, FOOT, STREET } from './survey';
import { Thin } from './thin';

/** Materials of a modelled front, by their names in the .glb. */
type Part = 'iron' | 'sash' | 'slate' | 'brass';
/** Fronts that stand as models: built by art/street/build.py, `from` and `to` in metres of the block. */
const MODELS: ReadonlyArray<{ file: string; lot: string; block: BlockId; from: number; to: number }> = [
  { file: 'cg_28', lot: '28-30', block: 'canalGrand', from: 91.2, to: 106.2 }, { file: 'bs_72', lot: '72-76', block: 'broomeSpring', from: 84.6, to: 107.3 },
];
/** Short names of the blocks for the light maps of their ground, light/<block>/<short name>_ground. */
const GROUNDS: Record<BlockId, string> = { canalGrand: 'cg', broomeSpring: 'bs' };
/** Light maps that O2 has baked and that lie in public/light. What is not here takes the light of the grid. When a new one is there its name goes in here, nothing else changes. */
const BAKED: ReadonlySet<string> = new Set(['cg_ground', 'cg_28', 'bs_ground', 'bs_72']);
/** Width of the tile of art/street/setts.py, metres. */
const SETTS = 2.56;
/** The same for art/street/bricks.py. */
const BRICKS = 1.6256;
/** The paint of a crossing is drawn up to here. */
const PAINT = 130;
/** Up to here the full model, beyond it the coarse one. The second number keeps it from flickering at the edge. */
const NEAR = 40, SLACK = 4;
/** On Low the lenses in the pavement are drawn up to here: beyond it they are flatter than one of its dots. */
const VAULT = 60;
const PART_NAMES = Array.from({ length: PARTS }, (_, i) => `part ${i}`);
/** The end of the street stays this far ahead of the camera, before the last piece that stands (280 m). */
const END = 272;
/** Small goods in the rooms are drawn up to this far off, furniture up to the second number, metres. */
const GOODS = 12, FURNITURE = 28;

interface Placement extends Lamp { name: string }
/** The parts of a copy that `render` switches, looked up once. */
interface Pair { near: Object3D; far: Object3D; goods: Mesh | undefined; whole: Object3D | undefined; from: number; to: number; close: boolean }
interface Copy { stretches: Pair[]; models: Pair[]; paint: Object3D | undefined; sides: Object3D[]; rest: Object3D | undefined; vault: Object3D | undefined; loose: Object3D[]; low: boolean }
interface Shape { kind: SolidShape['kind']; part: number; a: number[]; b: number[]; turn?: number[]; radius: number; surface: Surface }
/** Fixed things of S2 and S3 with their shapes (D16). They hand a copy to src, because a view has no `art`. */
const placed = Object.values(import.meta.glob<Placement[]>('../{objects,machines}/placements.json', { eager: true, import: 'default' })).flat();
const shapes: Record<string, Shape[]> = Object.assign({}, ...Object.values(import.meta.glob<Record<string, Shape[]>>('../{objects,machines}/solids.json', { eager: true, import: 'default' })));

const v = (a: ReadonlyArray<number>) => new Vector3(a[0], a[1], a[2]);
function solidsOf(id: BlockId): SolidShape[] {
  const out: SolidShape[] = [];
  for (const lot of BLOCKS[id].lots) {
    const s = lot.side === 'right' ? 1 : -1, box = (u0: number, u1: number, high: number, wide: number) => out.push({ kind: 'box', part: 0, a: new Vector3(s * (STREET.front - wide / 2 + 0.02), high / 2 - 0.015, -(lot.at + (u0 + u1) / 2)), b: new Vector3(wide / 2 - 0.02, high / 2 - 0.015, Math.abs(u1 - u0) / 2 - 0.02), radius: 0, surface: 'ironPlate' });
    // The modelled front has its own: one platform along the whole house, steps in the middle.
    if (lot.id === '28-30') { box(0.25, lot.width - 0.25, FOOT + lot.stoop, 1.17); continue; }
    for (const p of platformsOf(lot)) {
      box(p.from, p.to, FOOT + p.high, p.out);
      for (let i = 1; i <= p.steps; i++) { const from = (p.end > 0 ? p.to : p.from) + p.end * TREAD * (i - 1); box(Math.min(from, from + p.end * TREAD), Math.max(from, from + p.end * TREAD), FOOT + p.high * (1 - i / (p.steps + 1)), p.out); }
    }
  }
  out.push(...standing(id));
  return out;
}
/** What S2 and S3 have fixed to the street in this piece, block or crossing. */
function standing(id: BlockId | CrossingId): SolidShape[] {
  const out: SolidShape[] = [], up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1);
  for (const p of placed) {
    if (p.block !== id) continue;
    const turn = new Quaternion().setFromAxisAngle(up, p.yaw), m = new Matrix4().compose(new Vector3(p.x, p.y, -p.at), turn, one);
    for (const s of shapes[p.name] ?? []) {
      out.push(s.kind === 'box'
        ? { kind: 'box', part: 0, a: v(s.a).applyMatrix4(m), b: v(s.b), turn: s.turn ? turn.clone().multiply(new Quaternion(...(s.turn as [number, number, number, number]))) : turn, radius: s.radius, surface: s.surface }
        : { kind: s.kind, part: 0, a: v(s.a).applyMatrix4(m), b: v(s.b ?? s.a).applyMatrix4(m), radius: s.radius, surface: s.surface });
    }
  }
  return out;
}

const LOOKS: Record<Stuff | Floor | Part | 'rooms' | 'crossroad' | 'patch' | 'marks' | 'glassFar' | 'paneFar', { id: MaterialId; params?: Record<string, number> }> = {
  castIron: { id: 'castIron', params: { color: 0xffffff } }, brick: { id: 'brick', params: { color: 0xffffff, tile: 1 / BRICKS } }, stone: { id: 'stone', params: { color: 0xffffff } },
  steel: { id: 'castIron', params: { color: 0xffffff, chips: 0.5 } }, 
  // A dark window. Behind it is no room but the sky on the other side of the house: at a density of 0.9 a tenth of that came through, one flat blue in every window.
  glass: { id: 'glass', params: { density: 1 } },
  // Seen flat from afar the ripples of old glass throw every pixel's mirror to another place, and the pane glitters: even and a little dull.
  glassFar: { id: 'glass', params: { wave: 0, roughness: 0.28, density: 1 } }, paneFar: { id: 'shopGlass', params: { wave: 0, roughness: 0.28 } },
  // Rooms carry their light in the picture: 1 is PEAK cd/m2.
  rooms: { id: 'emitter', params: { nits: PEAK, root: 1 } },
  // Of the modelled fronts.
  iron: { id: 'castIron', params: { color: 0xf4e6d2, chips: 0.25, dirt: 0.5 } }, sash: { id: 'castIron', params: { color: 0xffffff, chips: 0.1, dirt: 0.35 } }, slate: { id: 'stone', params: { color: 0xffffff } }, brass: { id: 'brass' },
  pane: { id: 'shopGlass' },
  // Thick lenses in cast iron in the pavement. Water stands on a part of them.
  vault: { id: 'vaultGlass', params: { low: 1, water: 0.3 } },
  // `low`: these carry the attribute `low`, 0 a normal place .. 1 the bottom of a puddle.
  road: { id: 'block', params: { tile: 1 / SETTS, low: 1 } }, crossroad: { id: 'asphalt', params: { water: 0.38, relief: 1.5, roughness: 0.4 } }, patch: { id: 'asphalt', params: { low: 1, water: 0.36, relief: 2.6, color: 0x484a4e, roughness: 0.58 } },
  // Paint, tar and iron on a crossing take their colour from the corners and get as wet as the asphalt they lie on.
  marks: { id: 'asphalt', params: { color: 0xffffff, relief: 0.7, water: 0.36 } }, kerb: { id: 'kerb' }, pavement: { id: 'pavement', params: { low: 1 } },
};

export function create(): StreetModule {
  let ctx: GameContext;
  /** The light bake (art/light/scene.mjs, no camera) sees every surface that can have a map, the game asks only for maps that are there. */
  const baked = (atlas: string) => BAKED.has(atlas) || !ctx.camera, groundOf = (id: BlockId) => (baked(`${GROUNDS[id]}_ground`) ? GROUNDS[id] : '');
  const layout = layoutOf(placed), looks = new Map<string, Material>(), solids = { canalGrand: solidsOf('canalGrand'), broomeSpring: solidsOf('broomeSpring'), grand: standing('grand'), spring: standing('spring') };
  const built = new Map<string, Group>(), free = new Map<string, Object3D[]>(), used = new Map<number, Object3D>(), ends = [new Group(), new Group()] as const, spot: Spot2 = { height: 0, surface: 'asphalt' };

  const put = (g: BufferGeometry, name: string, look = name) => {
    const m = new Mesh(g, looks.get(look));
    m.name = name;
    m.castShadow = m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    return m;
  };
  /** `own`: name of a block whose ground has a light map. */
  const mesh = (sheet: Sheet, name: Stuff | Floor | 'crossroad' | 'patch', own = '', block: BlockId | null = null) => {
    const g = sheet.geometry();
    if (name === 'road' || name === 'crossroad' || name === 'patch' || name === 'kerb' || name === 'pavement') {
      // Metres of the piece, so that the stones run on over the middle of the road and through every joint of the strips.
      const p = g.getAttribute('position'), uv = g.getAttribute('uv');
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), -p.getZ(i));
      g.deleteAttribute('color');
      if (block && name !== 'kerb') {
        const low = new Float32Array(p.count), deep = name === 'patch' ? soak : lowAt;
        for (let i = 0; i < p.count; i++) low[i] = deep(block, p.getX(i), -p.getZ(i));
        g.setAttribute('low', new BufferAttribute(low, 1));
      }
      if (!block && name === 'pavement') {
        // The slants beside a ramp hold no water: with it they stood on the corner like splinters of a mirror.
        const n = g.getAttribute('normal'), low = new Float32Array(p.count);
        for (let i = 0; i < p.count; i++) low[i] = -Math.min(1.5, Math.max(0, Math.hypot(n.getX(i), n.getZ(i)) - 0.03) * 12);
        g.setAttribute('low', new BufferAttribute(low, 1));
      }
      if (own && block) {
        const { length } = BLOCKS[block];
        const light = new Float32Array(2 * p.count), at: [number, number] = [0, 0];
        for (let i = 0; i < p.count; i += 4) for (let k = 0; k < 4; k++) { groundMap(p.getX(i + k), -p.getZ(i + k), -(p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2) + p.getZ(i + 3)) / 4, length, at); light.set(at, 2 * (i + k)); }
        g.setAttribute('uv1', new BufferAttribute(light, 2));
      }
    }
    return put(g, name, own ? `${own}.${name}` : name);
  };
  let shapesOfRooms: ArrayBuffer;
  /** Rooms and lit blinds of a heap. */
  const inside = (heap: Heap): BufferGeometry | null => furnish(shapesOfRooms, heap.rooms, heap.blinds, heap.coarse);
  /** Near models that are still on their way. */
  const late: Array<Promise<void>> = [];
  /**
   * The coarse model comes with the first download and stands in for the full one until that is there. Both are packed over one grid with the same corners (art/street/onegrid.mjs),
   * so they change places without a new shader, and the mirror can draw the one in the place of the other.
   */
  const load = async (c: GameContext, file: string): Promise<{ near: Group; far: Group }> => {
    const near = new Group(), far = new Group();
    near.name = `${file} near`;
    far.name = `${file} far`;
    /** By the names of their materials. Its own plain rooms stay out: `rooms28` in house.ts furnishes it. `grid` only holds the common grid open. */
    const read = async (url: string, group: LoadGroup): Promise<Map<string, Mesh>> => {
      const { scene } = await c.assets.gltf(url, group), out = new Map<string, Mesh>();
      scene.updateMatrixWorld(true);
      scene.traverse((o) => { const m = o as Mesh, name = m.isMesh ? (m.material as Material).name : ''; if (name && name !== 'room' && name !== 'lamp' && name !== 'grid') out.set(name, m); });
      return out;
    };
    const rough = await read(`street/${file}-far.glb`, 'first');
    for (const g of [near, far]) for (const [name, m] of rough) {
      const glass = name === 'glass', part = new Mesh(m.geometry, glass ? looks.get(g === far ? 'paneFar' : 'pane') : looks.get(`${file}.${name}`) ?? looks.get(name));
      part.name = name;
      part.castShadow = !glass;
      part.receiveShadow = true;
      part.matrixAutoUpdate = false;
      part.matrix.copy(m.matrixWorld);
      g.add(part);
    }
    late.push(read(`street/${file}.glb`, 'stream').then((fine) => {
      for (const [name, m] of fine) m.geometry.userData['coarse'] = rough.get(name)?.geometry; // on the geometry: three turns the userData of a mesh into text with every clone
      for (const o of [near, ...[...used.values(), ...[...free.values()].flat()].map((p) => p.getObjectByName(near.name))]) for (const m of (o?.children ?? []) as Mesh[]) m.geometry = fine.get(m.name)?.geometry ?? m.geometry;
    }, (e: unknown) => { console.warn(`[street] ${file} stays coarse`, e); }));
    return { near, far };
  };
  /** How a street goes on where nobody gets to: two of a kind, one behind the other end of the avenue, and both again in the cross streets. */
  const tails: Array<Array<readonly [BufferGeometry, string, string]>> = [];
  const tail = (i: number): Mesh[] => {
    if (!tails[i]) {
      const heap = farEnd(i ? 0 : 17), lit = inside(heap);
      tails[i] = [...[...heap.sheets].map(([stuff, sheet]) => [sheet.geometry(), stuff, stuff === 'glass' ? 'glassFar' : stuff] as const), ...(lit ? [[lit, 'rooms', 'rooms'] as const] : [])];
    }
    return tails[i]!.map(([g, name, look]) => { const m = put(g, name, look); m.castShadow = false; if (name === 'rooms') m.receiveShadow = false; return m; });
  };
  const build = (name: BlockId | CrossingId, models: ReadonlyMap<string, { near: Group; far: Group }>): Group => {
    const g = new Group(), block = name === 'canalGrand' || name === 'broomeSpring';
    g.name = name;
    for (const [part, sheet] of block ? blockFloor(BLOCKS[name].length) : crossingFloor(name)) g.add(mesh(sheet, !block && part === 'road' ? 'crossroad' : part, block ? groundOf(name) : '', block ? name : null));
    if (!block) { const paint = put(markings(name).geometry(), 'paint', 'marks'); paint.castShadow = false; g.add(paint);
      for (const s of [-1, 1]) {
        const side = new Group(); side.name = `side ${s}`; side.visible = false;
        side.position.set(s * FAR_X, 0, -CROSSINGS[name].length / 2); side.rotation.y = (-s * Math.PI) / 2;
        for (const m of tail((s > 0 ? 0 : 1) ^ (name === 'grand' ? 0 : 1))) side.add(m);
        g.add(side);
      }
    }
    if (block) {
      // The light bake knows by this name what lies on the road and needs a map of its own (art/light/loop.py).
      const cover = mesh(patches(name), 'patch', groundOf(name), name);
      cover.name = 'crossroad';
      g.add(cover);
      const own = new Set(MODELS.filter((m) => m.block === name).map((m) => m.lot)), panels: BufferGeometry[] = [];
      for (let i = 0; i < PARTS; i++) {
        const near = new Group(), far = new Group(), simple = new Map<string, BufferGeometry>();
        near.name = `${PART_NAMES[i]} near`; far.name = `${PART_NAMES[i]} far`;
        const rough = houses(name, own, true, i), fine = houses(name, own, false, i), rooms = inside(rough);
        for (const [stuff, sheet] of rough.sheets) if (!sheet.empty) simple.set(stuff, sheet.geometry());
        // Far away the steel is drawn with the iron: one draw less.
        const iron = simple.get('castIron'), steel = simple.get('steel');
        for (const [stuff, g] of simple) if (stuff !== 'steel' || !iron) far.add(put(stuff === 'castIron' && steel ? mergeGeometries([g, steel]) : g, stuff, stuff === 'glass' ? 'glassFar' : stuff));
        const lit = inside(fine);
        if (lit && rooms) {
          const g = lit, m = put(g, 'rooms'), low = rooms;
          g.userData['coarse'] = low;
          m.castShadow = m.receiveShadow = false; m.name = 'goods';
          near.add(m);
          const o = put(low, 'rooms');
          o.castShadow = o.receiveShadow = false;
          far.add(o);
        }
        for (const [stuff, sheet] of fine.sheets) {
          if (sheet.empty) continue;
          if (stuff === 'vault') { panels.push(sheet.geometry()); continue; }
          const m = mesh(sheet, stuff), low = simple.get(stuff);
          // What the mirror draws.
          if (low) m.geometry.userData['coarse'] = low;
          near.add(m);
        }
        far.visible = false;
        g.add(near, far);
      }
      // All pavement glass of a block is one mesh. The light bake goes without: it would cover the pavement, whose light it takes.
      if (panels.length && ctx.camera) {
        const all = mergeGeometries(panels), p = all.getAttribute('position'), low = new Float32Array(p.count);
        all.deleteAttribute('color');
        for (let i = 0; i < p.count; i++) low[i] = lowAt(name, p.getX(i), -p.getZ(i));
        all.setAttribute('low', new BufferAttribute(low, 1));
        const m = put(all, 'vault'); m.castShadow = false; g.add(m);
      }
    }
    for (const m of MODELS) if (m.block === name) { const { near, far } = models.get(m.file)!; far.visible = false; g.add(near, far); }
    return g;
  };
  /** The piece at world z. No memory is made here: the game asks 50 times a step. */
  const pieceAt = (z: number): StreetPiece | null => {
    for (let i = 0; i < ctx.pieces.length; i++) {
      const p = ctx.pieces[i]!, d = p.entry.elements[14]! - z;
      if (d >= 0 && d < p.length) return p;
    }
    return null;
  };
  /** What Low draws instead (thin.ts). */
  const thin = new Thin(), copies = new Map<Object3D, Copy>(), spotOf = new Vector3();
  const layThin = (o: Object3D, name: string) => { thin.lay(o, new Map(MODELS.filter((m) => m.block === name).map((m) => [m.file, new Color(LOOKS.iron.params!['color'])]))); copies.delete(o); };
  const copyOf = (o: Object3D, p: StreetPiece): Copy => {
    let own = copies.get(o);
    if (own) return own;
    const pair = (name: string, from: number, to: number): Pair => { const near = o.getObjectByName(`${name} near`)!, far = o.getObjectByName(`${name} far`)!; return { near, far, goods: near.getObjectByName('goods') as Mesh | undefined, whole: far.getObjectByName('whole'), from, to, close: near.visible }; };
    const long = p.length / PARTS, part = p.block ? PART_NAMES.map((name, k) => pair(name, k * long, (k + 1) * long)) : [];
    own = { stretches: part, models: MODELS.filter((m) => m.block === p.block).map((m) => pair(m.file, m.from, m.to)), paint: o.getObjectByName('paint'), sides: o.children.filter((m) => m.name.startsWith('side ')), rest: o.getObjectByName('rest'), vault: o.children.find((m) => m.name === 'vault'), loose: o.children.filter((m) => (m as Mesh).isMesh && m.name !== 'paint'), low: false };
    copies.set(o, own);
    return own;
  };
  /** From or to Low. */
  const redress = (o: Object3D, own: Copy, low: boolean) => {
    own.low = low;
    for (const { far, whole } of own.models) if (whole) for (const m of far.children) if (m.name !== 'glass') m.visible = (m === whole) === low;
    if (!low) { o.visible = true; if (own.rest) own.rest.visible = false; for (const m of own.loose) m.visible = true; }
  };
  const height = (p: StreetPiece, x: number, d: number): boolean => (p.crossing ? crossingAt(p.crossing, x, d, spot) : blockAt(x, spot));

  return {
    name: 'street', layout,
    async init(c) {
      ctx = c;
      const tile = (name: string, layers: string[]) => Promise.all(layers.map((k) => c.assets.texture(`street/${name}_${k}.ktx2`, 'first', { srgb: k === 'c', repeat: true })));
      // Without its light map a front takes the light of the grid, like all others.
      const light = (block: string, atlas: string, size: number) => c.light.kit?.lightMaps?.(c.assets, `light/${block}`, atlas, size).catch(() => undefined);
      const lit = Object.entries(GROUNDS).filter(([, own]) => baked(`${own}_ground`)), modelled = MODELS.filter((m) => baked(m.file));
      const [[baseColor, normal, orm, height], [red, joints, rough], [lens, dome, worn, rise], grounds, fronts, emissive, shapes3] = await Promise.all([tile('setts', ['c', 'n', 'orm', 'h']), tile('bricks', ['c', 'n', 'orm']), tile('vault', ['c', 'n', 'orm', 'h']), Promise.all(lit.map(([block, own]) => light(block, `${own}_ground`, GROUND_MAP.size))), Promise.all(modelled.map((m) => light(m.block, m.file, 2048))), c.assets.texture('street/rooms.ktx2', 'first', { srgb: true }), c.assets.buffer('street/rooms.bin', 'first')]);
      shapesOfRooms = shapes3;
      const make = (key: string, name: keyof typeof LOOKS, baked?: { sky: Texture; lamps: Texture }) => {
        const look = LOOKS[name];
        looks.set(key, c.materials.get({ key: `street.${key}`, id: look.id, ...(look.params ? { params: look.params } : {}), ...(name === 'road' ? { maps: { baseColor, normal, orm, height } } : name === 'brick' ? { maps: { baseColor: red, normal: joints, orm: rough } } : name === 'vault' ? { maps: { baseColor: lens, normal: dome, orm: worn, height: rise } } : name === 'rooms' ? { maps: { emissive } } : {}), ...(baked ? { baked } : {}) }));
      };
      for (const name of Object.keys(LOOKS) as Array<keyof typeof LOOKS>) make(name, name);
      looks.get('marks')!.vertexColors = looks.get('rooms')!.vertexColors = true;
      lit.forEach(([, own], i) => { for (const name of ['road', 'kerb', 'pavement', 'crossroad', 'patch'] as const) make(`${own}.${name}`, name, grounds[i]); });
      modelled.forEach((m, i) => { for (const name of ['iron', 'sash', 'slate', 'brass', 'steel'] as const) if (m.file === 'cg_28' || name === 'iron') make(`${m.file}.${name}`, name, fronts[i]); });
      const models = new Map(await Promise.all(MODELS.map(async (m) => [m.file, await load(c, m.file)] as const)));
      // The light bake has no camera and wants everything at once (art/light/scene.mjs).
      if (!c.camera) await Promise.all(late);
      for (const name of ['canalGrand', 'grand', 'broomeSpring', 'spring'] as const) built.set(name, build(name, models));
      if (c.camera && c.quality === 'low') for (const [name, o] of built) layThin(o, name);
      ends.forEach((g, i) => {
        g.name = i ? 'end behind' : 'end ahead';
        for (const m of tail(i)) g.add(m);
        if (i) g.rotation.y = Math.PI;
        c.world.add(g);
      });
    },
    /** Full models near the camera, coarse ones further off. */
    render(c) {
      const z = c.camera.position.z, first = c.pieces[0], low = c.quality === 'low';
      ends[0].position.set(0, 0, z - END);
      if (first) ends[1].position.set(0, 0, first.entry.elements[14]! + 0.5);
      // A long lens brings things nearer: what counts is their size in the picture. 1.9 belongs to the camera of the game.
      const lens = Math.max(1, c.camera.projectionMatrix.elements[5]! / 1.9), reach = NEAR * lens;
      if (low) thin.look(c.camera);
      for (let i = 0; i < c.pieces.length; i++) {
        const p = c.pieces[i]!, o = used.get(p.id), d = p.entry.elements[14]! - z;
        if (!o) continue;
        const own = copyOf(o, p), at = spotOf.setFromMatrixPosition(p.entry), seen = (m: Object3D) => !low || thin.seen(o.name, m.name, at);
        if (low !== own.low) redress(o, own, low);
        // What begins behind the front of the painted end is not to be seen.
        if (low) { o.visible = -d < END; if (!o.visible) continue; for (const m of own.loose) m.visible = seen(m); }
        if (!p.block) {
          // Seen this flat the stripes of a crossing are lower than one dot from here on.
          own.paint!.visible = -d < PAINT * lens && seen(own.paint!);
          // One looks round the corner into a cross street only from its mouth.
          for (const side of own.sides) side.visible = d > -8 && d < p.length + 8 && seen(side);
          continue;
        }
        const change = (m: Pair) => {
          const { near, far, from, to } = m, away = Math.max(from - d, d - to, 0), there = seen(far);
          m.close = away < (m.close ? reach + SLACK : reach);
          near.visible = m.close && there;
          far.visible = !m.close && there;
          // Cups, books and leaves only behind the windows close by.
          if (near.visible && m.goods) m.goods.geometry.setDrawRange(0, away < GOODS * lens ? Infinity : (m.goods.geometry.userData[away < FURNITURE * lens ? 'big' : 'walls'] as number));
        };
        own.models.forEach(change);
        own.stretches.forEach(change);
        if (low && own.rest) {
          if (own.vault?.visible) own.vault.visible = -d < VAULT;
          let k = PARTS;
          while (k > 0 && !own.stretches[k - 1]!.close) own.stretches[--k]!.far.visible = false;
          thin.show(own.rest, o.name, k);
        }
      }
    },
    setQuality(quality) {
      if (quality !== 'low') return;
      for (const [name, o] of built) layThin(o, name);
      for (const list of free.values()) for (const o of list) layThin(o, o.name);
      for (const o of used.values()) layThin(o, o.name);
    },
    /** The same meshes at another place. */
    async prepare(p) {
      const name = (p.block ?? p.crossing)!;
      let o = free.get(name)?.pop();
      if (!o) thin.part((o = built.get(name)!.clone()));
      o.visible = true; // else the engine would not build its shaders
      used.set(p.id, o);
      return o;
    },
    release(id) {
      const o = used.get(id);
      if (!o) return;
      used.delete(id);
      const list = free.get(o.name);
      if (list) list.push(o); else free.set(o.name, [o]);
    },
    dispose() {
      for (const g of built.values()) g.traverse((o) => { (o as Partial<Mesh>).geometry?.dispose(); });
      for (const g of ends) { g.removeFromParent(); for (const m of g.children) (m as Mesh).geometry.dispose(); }
      thin.dispose();
      built.clear(); free.clear(); used.clear(); copies.clear();
    },
    query: {
      ground(x, z, out) {
        const p = pieceAt(z);
        if (!p) return false;
        const base = p.entry.elements[13]!, d = p.entry.elements[14]! - z, e = 0.04;
        if (!height(p, x, d)) return false;
        const h = spot.height, surface = spot.surface;
        // The slope, but not over the edge of a kerb.
        let sx = height(p, x + e, d) && spot.surface === surface ? (spot.height - h) / e : height(p, x - e, d) && spot.surface === surface ? (h - spot.height) / e : 0;
        const sz = d + e < p.length && height(p, x, d + e) && spot.surface === surface ? (spot.height - h) / e : 0;
        if (Math.abs(sx) > 0.3) sx = 0;
        out.height = base + h;
        out.normal.set(-sx, 1, sz).normalize();
        const water = p.block ? waterAt(lowAt(p.block, x, d)) : 0;
        out.surface = water > 0.002 ? 'puddle' : surface;
        out.wetness = 1;
        out.waterDepth = water;
        return true;
      },
      roadHeight(distance) {
        for (let i = 0; i < ctx.pieces.length; i++) {
          const p = ctx.pieces[i]!;
          if (distance >= p.startDistance && distance < p.startDistance + p.length) return p.entry.elements[13]!;
        }
        return ctx.pieces[0]?.entry.elements[13] ?? 0;
      },
      solids: (p) => solids[(p.block ?? p.crossing)!],
    },
  };
}
