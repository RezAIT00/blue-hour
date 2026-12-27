// People on the pavement: a few invented passers-by, never in her way, no hazard, no event. Shapes, cloth and every moment of their
// movement come from public/people/cast.bin (art/people). All of them are one mesh and one draw, their open umbrellas a second one. O4.
import { Bone, BufferAttribute, BufferGeometry, Group, Matrix4, Object3D, Skeleton, SkinnedMesh, Vector3 } from 'three';
import type { NodeMaterial } from 'three/webgpu';
import type { GameContext, GroundHit, MaterialRequest, PeopleModule, PersonNear, StreetPiece } from '../contracts';
import * as TSL from 'three/tsl';
import { Glance } from './glance';
import { PLACES, type Place, isThere } from './places';

// The shader language without its static types, as in src/materials/tsl.ts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;
const t = TSL as unknown as Record<string, N>;

interface Person { who: string; bones: [number, number]; /** Bone, heel and ball of each sole. */ soles: [number, number, number, number, number, number, number][]; moments: number; frames: number; period: number; speed: number; neck: [number, number, number]; head: [number, number, number]; neckBone: number; headBone: number; triangles: number; strike: number; umbrella: boolean }
interface Cast { low: [number, number, number]; size: number; bones: number; points: number; arrays: Record<string, [number, number]>; people: Person[] }
interface Stand { readonly piece: StreetPiece; readonly place: Place; readonly id: number }
/** Someone and the place where they are now. */
interface Slot { person: Person; clock: number; walked: number; stand: Stand | null; glance: Glance; /** One dark spot under each sole. */ soles: Object3D[]; contacts: { strength: number; remove(): void }[]; told: Told }
type Told = { -readonly [K in keyof PersonNear]: PersonNear[K] };

/** Nobody appears nearer than this, and nobody goes before she is so far past. */
const AHEAD = 95, BEHIND = 12, HEARD = 18;
/** The same for a place behind glass: from further off the corner of the house hides it. */
const UNSEEN = 34;
/** Heads turn after her, not towards her: she has to be nearly level first. From behind her the camera then sees no face. */
const PASSED = 1.5;
/** Half as wide and half as long as the dark under the part of a boot that carries. From behind one sees only what of it comes out behind the heel. */
const SOLE = [0.085, 0.17] as const;
/** So high (metres) may heel and ball be and still carry. */
const CARRIES = [0.022, 0.016] as const;
/** Weight makes it nearly black. */
const WEIGHT = 1.18;
const carries = (high: number, most: number): number => Math.max(0, Math.min(1, 1.2 - high / most));
/** Share of the gloss of canvas that wool has. */
const GLOSS = 0.1;
const SHOES: Record<string, 0 | 1 | 2> = { awning: 2, window: 1, grey: 1, rain: 2, cream: 2 };
/** They stop with both feet on the ground, so long after a heel has come down. */
const BOTH = 0.07;
/** They walk a little faster than the capture, which was of slow, heavy walking. */
export const HURRY = 1.25;

/** The matrices are written here and not by bones. The renderer keeps those of the picture before by itself, as long as they change only in `update`. */
class Written extends Skeleton {
  readonly next: Float32Array;
  constructor(count: number) {
    super(Array.from({ length: count }, () => new Bone()), Array.from({ length: count }, () => new Matrix4()));
    this.next = new Float32Array(count * 16);
  }
  override update(): void {
    if (!this.next) return; // the parent calls it while it is being made
    this.boneMatrices!.set(this.next);
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  }
}

function open(data: ArrayBuffer): { cast: Cast; near: BufferGeometry; coarse: BufferGeometry; up: BufferGeometry | null; upCoarse: BufferGeometry | null; frames: Float32Array } {
  const long = new Uint32Array(data, 0, 1)[0]!, cast = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, long))) as Cast, base = 4 + long;
  const part = <T>(Kind: new (b: ArrayBuffer, at: number, n: number) => T, name: string): T => new Kind(data, base + cast.arrays[name]![0], cast.arrays[name]![1]);
  const places = (name: string): BufferAttribute => {
    const fine = part(Uint16Array, name), o = new Float32Array(fine.length);
    for (let i = 0; i < fine.length; i++) o[i] = cast.low[i % 3]! + (fine[i]! / 65535) * cast.size;
    return new BufferAttribute(o, 3);
  };
  const both = (all: Record<string, BufferAttribute>, fine: string, far: string): [BufferGeometry, BufferGeometry] => {
    const g: [BufferGeometry, BufferGeometry] = [new BufferGeometry(), new BufferGeometry()];
    for (const one of g) for (const [name, a] of Object.entries(all)) one.setAttribute(name, a);
    g[0].setIndex(new BufferAttribute(part(Uint16Array, fine), 1)); g[1].setIndex(new BufferAttribute(part(Uint16Array, far), 1));
    return g;
  };
  const [near, coarse] = both({
    position: places('position'), normal: new BufferAttribute(part(Int8Array, 'normal'), 4, true), uv: new BufferAttribute(part(Uint16Array, 'uv'), 2, true),
    skinIndex: new BufferAttribute(part(Uint8Array, 'skinIndex'), 4), skinWeight: new BufferAttribute(part(Uint8Array, 'skinWeight'), 4, true),
  }, 'index', 'coarse');
  let up: BufferGeometry | null = null, upCoarse: BufferGeometry | null = null;
  if (cast.arrays['upBone']) {
    // Stiff: every point hangs on the one hand.
    const hand = part(Uint8Array, 'upBone'), index = new Uint8Array(hand.length * 4), weight = new Uint8Array(hand.length * 4);
    for (let i = 0; i < hand.length; i++) { index[i * 4] = hand[i]!; weight[i * 4] = 255; }
    [up, upCoarse] = both({
      position: places('upPosition'), normal: new BufferAttribute(part(Int8Array, 'upNormal'), 4, true), uv: new BufferAttribute(part(Uint16Array, 'upUv'), 2, true),
      skinIndex: new BufferAttribute(index, 4), skinWeight: new BufferAttribute(weight, 4, true),
    }, 'upIndex', 'upCoarse');
  }
  return { cast, near, coarse, up, upCoarse, frames: part(Float32Array, 'frames') };
}

export const create = (): PeopleModule => {
  const pieces = new Map<number, StreetPiece>(), slots: Slot[] = [], at = new Vector3(), eye = new Vector3();
  const hit: GroundHit = { height: 0, normal: new Vector3(), surface: 'pavement', wetness: 0, waterDepth: 0 };
  let skeleton: Written | null = null, frames: Float32Array = new Float32Array(0), last = Number.NaN, gone = false;
  const meshes: SkinnedMesh[] = [], near: Told[] = [];
  const LOOK: MaterialRequest['params'] = { wet: 0, detail: 0.35, sheen: 0.14, sheenColor: 0x6a6866 }, CLOTH: MaterialRequest['params'] = { wet: 0, detail: 0.2, twoSided: 1 };

  const load = async (ctx: GameContext): Promise<void> => {
    const sheet = (kind: string) => ctx.assets.texture(`people/cast_${kind}.ktx2`, 'stream', { srgb: kind === 'c', repeat: false });
    const [data, baseColor, normal, orm] = await Promise.all([ctx.assets.buffer('people/cast.bin', 'stream'), sheet('c'), sheet('n'), sheet('orm')]);
    if (gone) return;
    const { cast, near: fine, coarse, up, upCoarse, frames: moments } = open(data);
    frames = moments;
    skeleton = new Written(cast.bones);
    const maps = { baseColor, normal, orm }, add = (name: string, g: BufferGeometry, far: BufferGeometry, material: NodeMaterial): void => {
      const mesh = new SkinnedMesh(g, material);
      mesh.name = name; mesh.frustumCulled = false; mesh.receiveShadow = true;
      mesh.bindMode = 'detached';
      mesh.bind(skeleton!, new Matrix4());
      mesh.userData['coarse'] = far;
      meshes.push(mesh);
      ctx.world.add(mesh);
    };
    const worn = ctx.materials.get({ key: 'people.cast', id: 'canvas', skinned: true, params: LOOK, maps }) as NodeMaterial & { specularIntensity?: number };
    // Their coats are nearly black: with the full gloss of canvas one saw the lit fronts mirrored in the cloth, as golden loops with hard edges, and not the cloth.
    worn.specularIntensity = GLOSS;
    add('people', fine, coarse, worn);
    if (up && upCoarse) {
      const cloth = ctx.materials.get({ key: 'people.umbrella', id: 'canvas', skinned: true, params: CLOTH, maps }) as NodeMaterial & { colorNode: N; emissiveNode: N }, kit = ctx.light.kit;
      // The light of the shops on the far side comes through the wet cloth (agreed with O2, 27 Dec 00:58).
      if (kit) cloth.emissiveNode = (kit.irradiance(t['positionWorld'], t['normalWorld'].negate()) as N).mul(cloth.colorNode).mul(0.35);
      add('umbrellas', up, upCoarse, cloth);
    }
    for (const person of cast.people) {
      const soles = person.soles.map(() => new Object3D()), contacts: Slot['contacts'] = [];
      for (const sole of soles) { ctx.world.add(sole); const c = ctx.light.kit?.addContact(sole, SOLE[0], SOLE[1]); if (c) { c.strength = 0; contacts.push(c); } }
      slots.push({ person, clock: (0.37 * slots.length) % 1, walked: 0, stand: null, glance: new Glance(), soles, contacts, told: { id: 0, x: 0, ahead: 0, gait: -1, shoe: SHOES[person.who] ?? 0, umbrella: person.umbrella, glance: 0 } });
    }
  };

  /** The next place for somebody: the first one far enough ahead, or any ahead of her when the street has just been laid. */
  const choose = (slot: Slot, her: number, fresh: boolean): void => {
    let best: Stand | null = null, nearest = Infinity;
    for (const piece of pieces.values()) for (let i = 0; i < PLACES.length; i++) {
      const place = PLACES[i]!;
      if (place.who !== slot.person.who || place.block !== piece.block || !(piece.startDistance <= 0 || isThere(place, piece.seed))) continue; // the street of the start is always the same
      const d = piece.startDistance + place.at - her;
      if (d < (fresh ? 3 : place.inside ? UNSEEN : AHEAD) || d >= nearest) continue;
      nearest = d; best = { piece, place, id: piece.id * PLACES.length + i };
    }
    slot.stand = best; slot.walked = 0; slot.glance.rest();
  };

  const pose = (ctx: GameContext, slot: Slot, dt: number): void => {
    const { person: p, stand } = slot, [first, count] = p.bones, m = skeleton!.next;
    if (!stand) { m.fill(0, first * 16, (first + count) * 16); for (const s of slot.contacts) s.strength = 0; return; }
    const { place, piece } = stand, walks = p.speed > 0;
    // Someone who walks goes along the street, up or down, until the free stretch ends.
    const way = place.yaw === 0 ? 1 : -1;
    if (walks) {
      // The feet follow from the way that is walked, so they cannot slide, also not where the pace dies away at the end.
      const left = (place.long ?? 0) - slot.walked, stride = p.speed * p.period, both = p.strike + BOTH;
      slot.walked += Math.min(left, p.speed * HURRY * Math.min(1, left / 0.7) * dt);
      slot.clock = (((both + (slot.walked - (place.long ?? 0)) / stride) % 1) + 1) % 1;
    } else slot.clock = (slot.clock + dt / p.period) % 1;
    at.set(place.x, 0, -(place.at + (walks ? way * slot.walked : 0))).applyMatrix4(piece.entry);
    if (place.inside) at.y += 0.15; // the floors of the shops lie as high as the pavement
    else if (ctx.street.ground(at.x, at.z, hit)) at.y = hit.height;
    // Between two moments of the cycle.
    const f = slot.clock * p.moments, i0 = Math.floor(f) % p.moments, i1 = (i0 + 1) % p.moments, k = f - Math.floor(f), a = p.frames + i0 * count * 12, b = p.frames + i1 * count * 12;
    const c = Math.cos(place.yaw), s = Math.sin(place.yaw), g = slot.glance;
    g.load(frames, a, b, k, p);
    if (place.looks) { eye.copy(ctx.interpolated.position).sub(at); if (eye.z > PASSED) eye.set(0, 0, HEARD); g.follow(eye.x * c - eye.z * s, eye.y + 1.2 - p.head[1], eye.x * s + eye.z * c, dt); }
    for (let i = 0; i < count; i++) {
      const o = (first + i) * 16, u = a + i * 12, w = b + i * 12;
      for (let j = 0; j < 4; j++) {
        let x = frames[u + j]! + (frames[w + j]! - frames[u + j]!) * k, y = frames[u + 4 + j]! + (frames[w + 4 + j]! - frames[u + 4 + j]!) * k, z = frames[u + 8 + j]! + (frames[w + 8 + j]! - frames[u + 8 + j]!) * k;
        if (i === p.headBone || i === p.neckBone) { g.turn(x, y, z, j === 3, i === p.headBone); x = g.out[0]!; y = g.out[1]!; z = g.out[2]!; }
        const e = o + j * 4;
        m[e] = c * x + s * z + (j === 3 ? at.x : 0); m[e + 1] = y + (j === 3 ? at.y : 0); m[e + 2] = -s * x + c * z + (j === 3 ? at.z : 0); m[e + 3] = j === 3 ? 1 : 0;
      }
    }
    for (let i = 0; i < slot.soles.length; i++) {
      const [bone, hx, hy, hz, bx, by, bz] = p.soles[i]!, o = (first + bone) * 16, sole = slot.soles[i]!, contact = slot.contacts[i];
      // Heel and ball carry, each as long as it is down: the dark goes from the one to the other as the step rolls off, and is gone when the foot is in the air.
      const heel = carries(m[o + 1]! * hx + m[o + 5]! * hy + m[o + 9]! * hz + m[o + 13]! - at.y, CARRIES[0]), ball = carries(m[o + 1]! * bx + m[o + 5]! * by + m[o + 9]! * bz + m[o + 13]! - at.y, CARRIES[1]);
      const k = heel + ball > 0 ? heel / (heel + ball) : 0.5, x = bx + (hx - bx) * k, y = by + (hy - by) * k, z = bz + (hz - bz) * k;
      if (contact) contact.strength = WEIGHT * Math.max(heel, ball);
      sole.position.set(m[o]! * x + m[o + 4]! * y + m[o + 8]! * z + m[o + 12]!, at.y, m[o + 2]! * x + m[o + 6]! * y + m[o + 10]! * z + m[o + 14]!);
      sole.rotation.y = place.yaw;
    }
  };

  /** What one hears of them: the same objects for ever, the nearest first. */
  const tell = (her: number): void => {
    near.length = 0;
    for (const slot of slots) {
      const { stand, told, person: p } = slot;
      if (!stand) continue;
      const walks = p.speed > 0, ahead = stand.piece.startDistance + stand.place.at + (walks ? (stand.place.yaw === 0 ? 1 : -1) * slot.walked : 0) - her;
      if (Math.abs(ahead) > HEARD) continue;
      told.id = stand.id; told.x = stand.place.x; told.ahead = ahead; told.glance = Math.abs(slot.glance.yaw);
      told.gait = walks && (stand.place.long ?? 0) - slot.walked > 0.02 ? (slot.clock - p.strike + 1) % 1 : -1;
      let i = near.length;
      near.push(told);
      for (; i > 0 && Math.abs(near[i - 1]!.ahead) > Math.abs(ahead); i--) near[i] = near[i - 1]!;
      near[i] = told;
    }
  };

  return {
    name: 'people',
    near,
    async init(ctx) { void load(ctx).catch((e: unknown) => console.warn(e)); },
    async prepare(piece) { pieces.set(piece.id, piece); return new Group(); },
    release(id) { pieces.delete(id); if (!pieces.size) last = Number.NaN; /* All gone: the street is laid anew round her (another quality). */ for (const s of slots) if (s.stand?.piece.id === id) s.stand = null; },
    render(ctx, f) {
      if (!skeleton) return;
      // The engine takes every child of the world along when the origin moves. Theirs is written anew in every picture.
      for (const mesh of meshes) mesh.position.set(0, 0, 0);
      const her = ctx.interpolated.distance, fresh = !(Math.abs(her - last) < 30);
      last = her;
      for (const slot of slots) {
        const d = slot.stand && slot.stand.piece.startDistance + slot.stand.place.at + (slot.person.speed > 0 ? (slot.stand.place.yaw === 0 ? 1 : -1) * slot.walked : 0) - her;
        if (d === null || d < -BEHIND || fresh) choose(slot, her, fresh || (d === null && her < 1));
        pose(ctx, slot, f.renderDt);
      }
      tell(her);
    },
    dispose() { gone = true; for (const s of slots) { for (const c of s.contacts) c.remove(); for (const o of s.soles) o.removeFromParent(); } for (const mesh of meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); } skeleton?.dispose(); },
  };
};
