// The three machines of the workshop: Halloran No. 1, Foundry Twin, Paper Kite. Each is a mesh of its own on five joints (art/courier/engines.py) and hangs on her pack. O4.
import { Bone, BufferGeometry, type Object3D, Skeleton, type SkinnedMesh } from 'three';
import type { NodeMaterial } from 'three/webgpu';
import type { GameContext, LoadGroup } from '../contracts';

export const MACHINES = 3;
/** How rough each finish is against the sheet: brushed / blued, raw casting / black enamel, titanium / copper. Its colours are in the corners. */
const ROUGH = [[1, 0.9], [1.3, 0.72], [0.95, 0.8]] as const;
/** The wheels at full thrust, radians a second. Eleven, nine and seventeen blades: one that moves by more than half a gap between two pictures seems to stand still or to run backwards. */
const FAST = [15, 18, 10.5] as const;

interface Machine { mesh: SkinnedMesh; finish: readonly [BufferGeometry, BufferGeometry]; coarse: readonly [BufferGeometry, BufferGeometry]; wheels: readonly [Bone, Bone] }

/** The file has the colours of the second finish beside those of the first. Both shapes share everything else. */
export function twoFinishes(shape: BufferGeometry): [BufferGeometry, BufferGeometry] {
  const other = shape.getAttribute('color_1'), second = new BufferGeometry();
  if (!other) return [shape, shape];
  shape.deleteAttribute('color_1');
  second.setIndex(shape.index);
  for (const name of Object.keys(shape.attributes)) second.setAttribute(name, name === 'color' ? other : shape.getAttribute(name));
  second.boundingBox = shape.boundingBox; second.boundingSphere = shape.boundingSphere;
  return [shape, second];
}

export class Engine {
  private readonly made: (Machine | null)[] = Array.from({ length: MACHINES }, () => null);
  private readonly asked: (Promise<void> | null)[] = Array.from({ length: MACHINES }, () => null);
  private shown = -1;
  private coat = -1;
  private angle = 0;
  private gone = false;

  /** `hang` holds the meshes of the figure, `joints` are her own pack, left and right nozzle. All three are of one metal, only one of them is ever seen. */
  constructor(private readonly ctx: GameContext, private readonly hang: Object3D, private readonly joints: readonly [Object3D, Object3D, Object3D], private readonly metal: NodeMaterial) {}

  load(kind: number, group: LoadGroup): Promise<void> {
    return (this.asked[kind] ??= this.fetch(kind, group).catch((error: unknown) => { this.asked[kind] = null; throw error; }));
  }
  private async fetch(kind: number, group: LoadGroup): Promise<void> {
    const [near, far] = await Promise.all([this.ctx.assets.gltf(`courier/engine${kind}.glb`, group), this.ctx.assets.gltf(`courier/engine${kind}-far.glb`, group)]);
    if (this.gone) return;
    const pick = (root: Object3D): SkinnedMesh => { let found: SkinnedMesh | null = null; root.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) found = o as SkinnedMesh; }); if (!found) throw new Error(`engine${kind}.glb has no mesh`); return found; };
    const mesh = pick(near.scene), { bones, boneInverses } = mesh.skeleton, wheels = [bones[3] as Bone, bones[4] as Bone] as const;
    // Her pack and her nozzles carry it. The wheels are its own and turn on the pack.
    for (const w of wheels) this.joints[0].add(w);
    mesh.bind(new Skeleton([...this.joints as unknown as Bone[], ...wheels], boneInverses), mesh.bindMatrix);
    mesh.name = `engine${kind}`;
    mesh.material = this.metal;
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.visible = false;
    this.made[kind] = { mesh, finish: twoFinishes(mesh.geometry), coarse: twoFinishes(pick(far.scene).geometry), wheels };
    this.hang.add(mesh);
    this.shown = -1;
  }

  /** Every picture: the machine she wears, and its wheels. What is not there yet leaves the one before in its place. */
  show(kind: number, finish: number, spool: number, dt: number): void {
    const now = this.made[kind];
    if (!now) { if (!this.asked[kind]) void this.load(kind, 'stream').catch((e: unknown) => console.warn(e)); }
    else if (this.shown !== kind || this.coat !== finish) {
      for (const m of this.made) if (m) m.mesh.visible = m === now;
      const f = finish === 1 ? 1 : 0;
      now.mesh.geometry = now.finish[f];
      now.mesh.userData['coarse'] = now.coarse[f];
      (this.metal.userData['uniforms'] as Record<string, { value: number }>)['roughness']!.value = ROUGH[kind]![f];
      this.shown = kind; this.coat = finish;
    }
    const m = this.made[this.shown];
    if (!m) return;
    this.angle = (this.angle + FAST[this.shown as 0 | 1 | 2] * spool * dt) % (Math.PI * 2);
    m.wheels[0].rotation.y = this.angle; m.wheels[1].rotation.y = -this.angle;
  }

  dispose(): void { this.gone = true; for (const m of this.made) m?.mesh.removeFromParent(); }
}
