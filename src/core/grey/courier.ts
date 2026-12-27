import { CapsuleGeometry, Mesh, Vector3 } from 'three';
import type { BodyCapsule, BodyPart, CourierModule, Joint } from '../../contracts';

// Standing, 1.74 m tall, from her soles: x right, y up, z ahead. Mirrored for the right side.
const L: ReadonlyArray<[BodyPart, number, number, number, number, number, number, number]> = [
  ['helmet', 0, 1.60, 0.02, 0, 1.64, 0.02, 0.14], ['chest', 0, 1.18, 0, 0, 1.36, 0, 0.155], ['pelvis', 0, 0.94, 0, 0, 1.02, 0, 0.145],
  ['pack', 0, 1.12, -0.24, 0, 1.38, -0.24, 0.13], ['parcel', 0.27, 0.9, -0.04, 0.27, 1.0, -0.04, 0.1],
  ['upperArmLeft', -0.21, 1.38, 0, -0.27, 1.12, 0.02, 0.055], ['foreArmLeft', -0.27, 1.12, 0.02, -0.28, 0.88, 0.1, 0.045], ['handLeft', -0.28, 0.84, 0.12, -0.28, 0.76, 0.15, 0.04],
  ['thighLeft', -0.1, 0.92, 0, -0.11, 0.52, 0.03, 0.08], ['shinLeft', -0.11, 0.5, 0.03, -0.11, 0.14, -0.02, 0.055], ['footLeft', -0.11, 0.05, -0.05, -0.11, 0.05, 0.14, 0.05],
];
const parts = [...L, ...L.filter(([n]) => n.endsWith('Left')).map(([n, ax, ay, az, bx, by, bz, r]) => [n.replace('Left', 'Right') as BodyPart, -ax, ay, az, -bx, by, bz, r] as (typeof L)[number])];
const at: Record<Joint, BodyPart> = {
  helmet: 'helmet', visor: 'helmet', chest: 'chest', pelvis: 'pelvis', handLeft: 'handLeft', handRight: 'handRight', kneeLeft: 'shinLeft', kneeRight: 'shinRight',
  footLeft: 'footLeft', footRight: 'footRight', toeLeft: 'footLeft', toeRight: 'footRight', parcel: 'parcel',
};

/** Capsules in the size of her body. She leans with thrust and speed, nothing else moves. */
export const courier = (): CourierModule => {
  const body = parts.map(([part, , , , , , , radius]) => ({ part, a: new Vector3(), b: new Vector3(), radius })) satisfies BodyCapsule[];
  const drawn = parts.map(() => ({ a: new Vector3(), b: new Vector3() })), meshes: Mesh[] = [];
  const up = new Vector3(0, 1, 0), way = new Vector3();
  let lean = 0;
  /** Turned about her pelvis, 1 m above her soles. */
  const place = (out: Vector3, x: number, y: number, z: number, root: Vector3) => {
    const c = Math.cos(lean), s = Math.sin(lean), h = y - 1;
    return out.set(root.x + x, root.y + 1 + h * c - z * s, root.z - (z * c + h * s));
  };
  const pose = (root: Vector3, out: ReadonlyArray<{ a: Vector3; b: Vector3 }>) => parts.forEach(([, ax, ay, az, bx, by, bz], i) => {
    place(out[i]!.a, ax, ay, az, root);
    place(out[i]!.b, bx, by, bz, root);
  });
  return {
    name: 'courier', dispose() {},
    visual: {
      body, footSlipCm: 0,
      joint: (name, out) => out.copy(drawn[parts.findIndex(([p]) => p === at[name])]!.a),
      nozzle(side, position, direction) {
        const pack = drawn[3]!;
        position.copy(pack.a).add({ x: side === 'left' ? -0.12 : 0.12, y: -0.12, z: 0 });
        direction.subVectors(pack.a, pack.b).normalize();
      },
    },
    async init(ctx) {
      const material = ctx.materials.get({ key: 'grey.courier', id: 'canvas', params: { color: 0x7a2323 } });
      for (const [name, ax, ay, az, bx, by, bz, r] of parts) {
        const m = new Mesh(new CapsuleGeometry(r, Math.hypot(ax - bx, ay - by, az - bz), 6, 12), material);
        m.name = name;
        meshes.push(m);
        ctx.world.add(m);
      }
    },
    simulate(ctx, f) {
      const c = ctx.courier, want = c.grounded ? 0.12 : 0.35 + 0.35 * c.thrust;
      lean += (want - lean) * (1 - Math.exp(-f.dt * 7));
      if (f.frame <= 1) lean = 0.12;
      pose(c.position, body);
    },
    render(ctx) {
      pose(ctx.interpolated.position, drawn);
      meshes.forEach((m, i) => {
        const { a, b } = drawn[i]!;
        m.position.addVectors(a, b).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(up, way.subVectors(b, a).normalize());
      });
    },
  };
};
