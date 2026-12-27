// Wren Halloran, night courier. What she looks like comes from public/courier/wren.glb (art/courier), how she moves from motion.ts. O4.
import { Bone, Group, Object3D, Quaternion, type SkinnedMesh, Vector3 } from 'three';
import type { CourierModule, GameContext, Joint, MaterialId, Side } from '../contracts';
import { Engine } from './engine';
import { Heat } from './heat';
import { Film, thin } from './film';
import { Motion, type Told } from './motion';
import { ANGLES, B, BONES, N, PARENT, PER, Pose, S, turn } from './rig';
import { Shapes } from './shapes';

/** Mesh in the file → material, and whether it has a sheet of its own (art/courier/paint.py, paint_metal.py). The names are those of the things. */
const LOOK: Record<string, [MaterialId, Record<string, number>, boolean?]> = {
  jacket: ['canvas', { wet: 0, detail: 0.9, normalScale: 1.6, sheen: 0.3, sheenColor: 0x6a6866 }, true], trousers: ['canvas', { wet: 0, detail: 1, normalScale: 0.85, sheen: 0.25, sheenColor: 0x6a6866 }, true], helmet: ['helmet', { coat: 0.6, wet: 0.1, runs: 0 }, true], webbing: ['webbing', { wet: 0, detail: 0.3 }, true],
  // Metal and card have their colours in the corners (art/courier/build.py): aluminium, titanium, steel, copper, brass; parcel, string, dial, needle. Hide is boots, gloves and pad.
  metal: ['aluminium', { wet: 0.05, runs: 0 }, true], hide: ['leather', { wet: 0, detail: 0.7 }, true], card: ['paper', { color: 0xffffff }], visor: ['visor', { runs: 0 }], rubber: ['rubber', {}],
};
/** The cloth was draped with the limbs half bent, straight and far bent. Which limb asks for how much of which shape: side, joint, angle of the first drape, way to the other one (radians), most of it. */
const FOLDS: Record<string, readonly (readonly [number, number, number, number, number])[]> = {
  jacket: [[0, S.EL, 0.84, -0.70, 1], [1, S.EL, 0.84, -0.70, 1], [0, S.EL, 0.84, 0.91, 1.25], [1, S.EL, 0.84, 0.91, 1.25]],
  trousers: [[0, S.KN, 0.42, -0.35, 1], [1, S.KN, 0.42, -0.35, 1], [0, S.KN, 0.42, 1.19, 0.85], [1, S.KN, 0.42, 1.19, 0.85], [0, S.TF, 0.26, 0.82, 1.2], [1, S.TF, 0.26, 0.82, 1.2]],
};
/** Two more shapes after the folds: the ripple of loose cloth in the wind, a quarter of a wave apart. How fast it runs, turns a second at full wind, and how fast she must go for that. */
const RIPPLE = { jacket: 7.3, trousers: 8.6, wind: 15 };
/** Bone and place in it. */
const JOINTS: Record<Joint, readonly [number, number, number, number]> = {
  helmet: [B.head, 0, 0.09, -0.02], visor: [B.head, 0, 0.09, -0.16], chest: [B.chest, 0, 0.08, 0], pelvis: [B.pelvis, 0, 0, 0], handLeft: [B.hand[0], 0, -0.08, 0], handRight: [B.hand[1], 0, -0.08, 0], kneeLeft: [B.calf[0], 0, 0, 0], kneeRight: [B.calf[1], 0, 0, 0],
  footLeft: [B.foot[0], 0, 0, 0], footRight: [B.foot[1], 0, 0, 0], toeLeft: [B.toe[0], 0, 0, 0], toeRight: [B.toe[1], 0, 0, 0], parcel: [B.parcel, 0, -0.06, 0],
};
/** Where she touches the ground it is dark: bone, place in it, half width and half length (S5, second take: one could not see a boot take her weight). */
const DARK: readonly (readonly [number, number, number, number, number, number])[] = [
  [B.foot[0], 0, -0.09, -0.065, 0.105, 0.2], [B.foot[1], 0, -0.09, -0.065, 0.105, 0.2], [B.pelvis, 0, -0.08, 0.06, 0.2, 0.17], [B.chest, 0, 0.05, 0, 0.21, 0.24],
];
/** Mouth of a jet below its ball joint, metres. */
const MOUTH = 0.132;

export const create = (): CourierModule => {
  const shapes = new Shapes(), motion = new Motion(shapes);
  const seen = new Pose(), between = new Float64Array(ANGLES), turned = new Float64Array(4), v = new Float64Array(3), bones: Object3D[] = [], figure = new Group(), folded: { influences: number[]; folds: (typeof FOLDS)[string]; turns: number; at: number }[] = [];
  const at = (bone: number, x: number, y: number, z: number, out: Vector3): Vector3 => {
    turn(v, 0, now.g, bone * 4, x, y, z);
    return out.set(now.p[bone * 3]! + v[0]!, now.p[bone * 3 + 1]! + v[1]!, now.p[bone * 3 + 2]! + v[2]!);
  };
  /** Whoever asks in the fixed step gets the place of this step, whoever asks while drawing the drawn one. */
  let now = motion.pose;
  let home: Vector3 | null = null, hook: Vector3 | null = null;
  let gust = 0, jacketAt = 0;
  /** How much water runs down helmet, visor and engine, a knob of the materials. */
  const runs: { value: number }[] = [];
  const inHand = new Vector3(), back = new Quaternion(), grip = new Quaternion();
  let told: Told = { contact() {}, lift() {} }, engine: Engine | null = null, heat: Heat | null = null, film: Film | null = null, dress: (jacket: number) => void = () => {};
  const begin = (ctx: GameContext) => { shapes.machine = ctx.run.turbine; motion.reset(() => ctx.random('courier')); motion.step(ctx, 1 / 120, { contact() {}, lift() {} }); motion.before.set(motion.d); shapes.place(motion.pose); };

  return {
    name: 'courier',
    visual: {
      body: shapes.body,
      get footSlipCm() { return motion.slipCm; },
      joint(name, out) { const j = JOINTS[name]; return at(j[0], j[1], j[2], j[3], out); },
      nozzle(side: Side, position, direction) {
        const b = B.nozzle[side === 'left' ? 0 : 1];
        at(b, 0, -MOUTH, 0, position);
        turn(v, 0, now.g, b * 4, 0, -1, 0);
        direction.set(v[0]!, v[1]!, v[2]!);
      },
    },
    async init(ctx) {
      told = {
        contact: (foot, position, normal, surface, force) => ctx.events.emit('footContact', { foot, position, normal, surface, force }),
        lift: (foot, position) => ctx.events.emit('footLift', { foot, position }),
        touch: (part, position, normal, surface, speed) => ctx.events.emit('touched', { part, position, normal, surface, speed }),
      };
      ctx.events.on('runReset', () => { begin(ctx); heat?.reset(); });
      ctx.events.on('parcelThrown', () => motion.letGo());
      ctx.events.on('hit', (e) => { motion.part = e.part; if (e.forgiven) film?.tear(); });
      ctx.events.on('nearMiss', (e) => motion.missed(e.position, e.missedBy));
      ctx.events.on('delivered', (e) => motion.delivered(e.position));
      ctx.events.on('originShifted', (e) => motion.shifted(e.offset));
      // The street comes after her: until the first reset she only stands there.
      motion.pose.set(motion.d);
      motion.pose.solve(0, 0, 0, turned.fill(0).fill(1, 3));
      shapes.place(motion.pose);
      const sheets = Object.keys(LOOK).filter((n) => LOOK[n]![2]), sheet = (n: string, kind: string) => ctx.assets.texture(`courier/${n}_${kind}.ktx2`, 'first', { srgb: kind === 'c', repeat: n === 'webbing' || n === 'metal' });
      const [{ scene }, far, ...maps] = await Promise.all([ctx.assets.gltf('courier/wren.glb', 'first'), ctx.assets.gltf('courier/wren-far.glb', 'first'), ...sheets.map(async (n) => { const [baseColor, normal, orm] = await Promise.all([sheet(n, 'c'), sheet(n, 'n'), sheet(n, 'orm')]); return [n, { baseColor: baseColor!, normal: normal!, orm: orm! }] as const; })]), mapsOf = new Map(maps), byName = new Map<string, Object3D>();
      scene.traverse((o) => { if ((o as Bone).isBone) byName.set(o.name, o); });
      for (const name of BONES) { const b = byName.get(name); if (!b) throw new Error(`wren.glb has no bone ${name}`); bones.push(b); }
      const meshes: SkinnedMesh[] = [];
      scene.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) meshes.push(o as SkinnedMesh); });
      // The same skeleton in the same order, a tenth of the triangles: for the mirror in the wet road.
      const coarse = new Map<string, SkinnedMesh['geometry']>();
      far.scene.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) coarse.set(o.name, (o as SkinnedMesh).geometry); });
      for (const m of meshes) {
        m.userData['coarse'] = coarse.get(m.name);
        const [id, params] = LOOK[m.name] ?? LOOK['rubber']!, own = mapsOf.get(m.name), folds = FOLDS[m.name];
        m.material = ctx.materials.get({ key: `courier.${m.name}`, id, skinned: true, params, ...(own ? { maps: own } : {}) });
        if ('runs' in params) runs.push((m.material as SkinnedMesh['material'] & { userData: { uniforms: Record<string, { value: number }> } }).userData.uniforms['runs']!);
        if (m.name === 'jacket') jacketAt = folded.length;
        if (folds && m.morphTargetInfluences) folded.push({ influences: m.morphTargetInfluences, folds, turns: m.name === 'jacket' ? RIPPLE.jacket : RIPPLE.trousers, at: 0 });
        m.frustumCulled = false;
        m.castShadow = m.receiveShadow = true;
      }
      for (const [bone, x, y, z, wide, long] of DARK) { const spot = new Object3D(); spot.position.set(x, y, z); bones[bone]!.add(spot); ctx.light.kit?.addContact(spot, wide, long); }
      // The machine is a mesh of its own, because the workshop has three. It has the sheet of the other metal.
      const metal = mapsOf.get('metal')!, [id, params] = LOOK['metal']!;
      const steel = ctx.materials.get({ key: 'courier.engine', id, skinned: true, params, maps: metal });
      runs.push((steel.userData['uniforms'] as Record<string, { value: number }>)['runs']!);
      engine = new Engine(ctx, scene, [bones[B.pack]!, bones[B.nozzle[0]]!, bones[B.nozzle[1]]!], steel);
      await engine.load(0, 'first');
      scene.updateWorldMatrix(true, true);
      heat = new Heat(steel, bones[B.nozzle[1]]!.getWorldPosition(new Vector3()));
      film = new Film(ctx, meshes[0]!.skeleton, thin(ctx.materials.get({ key: 'courier.film', id: 'shopGlass', skinned: true, params: { local: 1, density: 0.06, dirt: 0.3, wave: 0.12, roughness: 0.25, torn: 1 } }), ctx.light.kit), (mesh) => scene.add(mesh));
      await film.load();
      // The second jacket is dyed, not cut anew: only its colours are fetched, when she first puts it on.
      const jacket = meshes.find((m) => m.name === 'jacket')!, red = jacket.material, [cloth, wax] = LOOK['jacket']!;
      let worn = 0, ochre: SkinnedMesh['material'] | null = null;
      dress = (next) => {
        if (next === worn) return;
        worn = next;
        if (next !== 1) jacket.material = red;
        else if (ochre) jacket.material = ochre;
        else void ctx.assets.texture('courier/ochre_c.ktx2', 'stream', { srgb: true, repeat: false }).then((baseColor) => {
          ochre = ctx.materials.get({ key: 'courier.jacket.ochre', id: cloth, skinned: true, params: wax, maps: { ...mapsOf.get('jacket')!, baseColor } });
          if (worn === 1) jacket.material = ochre;
        }, (e: unknown) => { worn = 0; console.warn(e); });
      };
      figure.name = 'wren';
      figure.add(scene);
      ctx.world.add(figure);
    },
    simulate(ctx, f) {
      shapes.machine = ctx.run.turbine;
      motion.step(ctx, f.dt, told);
      now = motion.pose;
      shapes.place(motion.pose);
      shapes.part(motion.push, f.dt);
      heat?.step(ctx.courier.thrust, f.dt);
    },
    render(ctx, f) {
      // When the origin moves the engine takes every child of the world along. Her root is already written in the new place.
      figure.position.set(0, 0, 0);
      const { position: p, orientation: r } = ctx.interpolated, { before, d } = motion;
      for (let i = 0; i < ANGLES; i++) between[i] = before[i]! + (d[i]! - before[i]!) * f.alpha;
      // The finger on the trigger follows the button.
      between[S.GR + PER] = Math.min(1.05, between[S.GR + PER]! * (0.93 + 0.1 * ctx.courier.thrust));
      turned[0] = r.x; turned[1] = r.y; turned[2] = r.z; turned[3] = r.w;
      seen.set(between);
      seen.solve(p.x, p.y, p.z, turned);
      now = seen;
      // Sleeves and trouser legs fold as the limb bends.
      for (const { influences, folds } of folded) for (let i = 0; i < folds.length; i++) { const [side, joint, from, way, most] = folds[i]!, k = (between[side * PER + joint]! - from) / way; influences[i] = k < 0 ? 0 : k > most ? most : k; }
      // And they ripple in the wind, in gusts. While she stands there is hardly any.
      const wind = Math.min(1, ctx.courier.velocity.length() / RIPPLE.wind);
      gust += f.renderDt * (0.6 + wind);
      for (const c of folded) {
        const n = c.folds.length, much = wind * (0.72 + 0.2 * Math.sin(gust * 2.3 + n) + 0.16 * Math.sin(gust * 5.1 + 2 * n));
        c.at = (c.at + c.turns * (0.35 + 0.65 * wind) * f.renderDt) % 1;
        c.influences[n] = much * Math.cos(c.at * 2 * Math.PI); c.influences[n + 1] = much * Math.sin(c.at * 2 * Math.PI);
      }
      const { q, lift } = seen;
      for (let i = 1; i < N; i++) bones[i]!.quaternion.set(q[i * 4]!, q[i * 4 + 1]!, q[i * 4 + 2]!, q[i * 4 + 3]!);
      for (const k of runs) k.value = ctx.courier.wetness;
      engine?.show(ctx.run.turbine, ctx.run.finish, ctx.courier.spool, f.renderDt);
      heat?.show(ctx);
      dress(ctx.run.jacket ?? 0);
      film?.show(ctx.run, f.renderDt, folded[jacketAt]!.influences, folded[1 - jacketAt]!.influences);
      // The parcel on its hook at her hip, or in her right hand, or thrown.
      const box = bones[B.parcel]!, w = motion.held;
      hook ??= box.position.clone();
      box.position.copy(hook); box.scale.setScalar(Math.max(motion.seen, 1e-3));
      if (w > 0) {
        const h = B.hand[1], a = PARENT[B.parcel]! * 4, i = h * 3;
        turn(v, 0, seen.g, h * 4, 0.075, 0.0, 0.0);
        const x = seen.p[i]! + v[0]! - seen.p[a / 4 * 3]!, y = seen.p[i + 1]! + v[1]! - seen.p[a / 4 * 3 + 1]!, z = seen.p[i + 2]! + v[2]! - seen.p[a / 4 * 3 + 2]!;
        back.set(-seen.g[a]!, -seen.g[a + 1]!, -seen.g[a + 2]!, seen.g[a + 3]!);
        box.position.lerp(inHand.set(x, y, z).applyQuaternion(back), w);
        box.quaternion.slerp(back.multiply(grip.set(seen.g[h * 4]!, seen.g[h * 4 + 1]!, seen.g[h * 4 + 2]!, seen.g[h * 4 + 3]!)), w);
      }
      const root = bones[0]!, hip = bones[B.pelvis]!;
      root.position.copy(p);
      root.quaternion.copy(r);
      home ??= hip.position.clone();
      hip.position.set(home.x + lift[0]!, home.y + lift[1]!, home.z + lift[2]!);
    },
    dispose() { engine?.dispose(); figure.removeFromParent(); },
  };
};

