// Second Skin: a clear film over jacket and trousers for as long as it holds (art/courier/build.py, film). One sees the cloth through it and
// it by a few long soft lights on its folds and by the drops on it; it does not shine. O4.
import type { Skeleton, SkinnedMesh } from 'three';
import type { NodeMaterial } from 'three/webgpu';
import type { GameContext, LightKit, RunState } from '../contracts';
import * as TSL from 'three/tsl';

// The shader language without its static types, as in src/materials/tsl.ts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;
const t = TSL as unknown as Record<string, N>;

/** Seconds: it closes round her, it tears at a hit, it comes off when its time is up. For the last ones it already has holes, so that she knows. */
const ON = 0.55, TORN = 0.4, OFF = 0.9, THIN = 5;
/** What comes through of the light on the film, with the jets off, and the share of that beside burning jets. Their light dies away over `GLOW` seconds (O2). */
const LEAST = 0.5, JETS = 1 / 10, GLOW = 0.4;

/**
 * O2's pane mirrors the whole street, and at the edge of a sleeve that is all of it: cloth under it turned to polished metal (O1, 27 Dec 01:38).
 * Beside burning jets it turned to white plastic (O5 and O1, 27 Dec 09:03). It is a clear film: weave, pockets and dust are seen through it, and a few thin lights lie on it.
 * So all light on it goes down while they burn (`gain`, set in `show`), highlights and all, and what is very bright is held (`cap`). The mirror fades where one looks along the film.
 * There it has a thin cool edge instead (`edge`; O5, 27 Dec 07:25), lit from behind her and from above, by which one tells it when the jets are off.
 * Both end just before her outline: on it they stood as a row of white teeth.
 */
export function thin(material: NodeMaterial, kit?: LightKit, cap = 1, fade = 0.3, edge = 0.08): NodeMaterial {
  const m = material as NodeMaterial & { outputNode: N }, pane = m.outputNode, knobs = (material.userData['uniforms'] ??= {}) as Record<string, N>;
  const gain = (knobs['gain'] = t['uniform'](LEAST)), half = (knobs['cap'] = t['uniform'](cap)), wide = (knobs['fade'] = t['uniform'](fade)), much = (knobs['edge'] = t['uniform'](edge));
  m.outputNode = t['Fn'](() => {
    const c = t['vec4'](pane).toVar(), facing = t['normalView'].dot(t['positionViewDirection']).abs().clamp(0, 1).toVar(), whole = t['smoothstep'](0.04, wide, facing).toVar();
    let lit = c.rgb.mul(whole), veil = c.a.mul(LEAST).mul(whole);
    if (kit) {
      const along = facing.oneMinus().toVar(), rim = along.mul(along).mul(along).mul(along).mul(t['smoothstep'](0, 0.01, c.a)).toVar();
      const place = t['positionWorld'], light = (kit.irradiance(place, t['normalWorld'].negate()) as N).add(kit.irradiance(place, t['vec3'](0, 1, 0))).mul(0.5);
      lit = lit.add(light.mul(t['vec3'](0.72, 0.88, 1)).mul(rim).mul(much).div(LEAST)); veil = veil.max(rim.mul(much).mul(2).min(0.45));
    }
    lit = lit.mul(gain).toVar();
    return t['vec4'](lit.div(t['max'](lit.r, lit.g, lit.b).div(half).add(1)), veil).mul(t['smoothstep'](0.02, 0.1, facing));
  })();
  return material;
}

export class Film {
  private mesh: SkinnedMesh | null = null;
  private torn = 1;
  private hit = false;
  private glow = 0;

  constructor(private readonly ctx: GameContext, private readonly skeleton: Skeleton, private readonly material: NodeMaterial, private readonly hang: (mesh: SkinnedMesh) => void) {}

  /** It hangs on her from the start, hidden: the warm-up has to see it, or its shader is built in the middle of a run. */
  async load(): Promise<void> {
    const { scene } = await this.ctx.assets.gltf('courier/film.glb', 'first');
    scene.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) this.mesh = o as SkinnedMesh; });
    const mesh = this.mesh!;
    mesh.bind(this.skeleton, mesh.bindMatrix);
    mesh.name = 'film'; mesh.material = this.material;
    mesh.frustumCulled = mesh.castShadow = mesh.receiveShadow = false;
    mesh.visible = false;
    if (this.ctx.light.kit) mesh.layers.set(this.ctx.light.kit.noMirrorLayer);
    this.hang(mesh);
  }
  /** A thing has torn it. */
  tear(): void { this.hit = true; }

  /** `folds` of jacket and of trousers, as they are in this picture, each with the ripple at its end. */
  show(run: RunState, dt: number, jacket: readonly number[], trousers: readonly number[]): void {
    const { mesh } = this;
    if (run.phase === 'ready') { this.torn = 1; this.hit = false; }
    if (run.shielded) { this.hit = false; this.torn = Math.max(0, this.torn - dt / ON); } else this.torn = Math.min(1, this.torn + dt / (this.hit ? TORN : OFF));
    if (!mesh) return;
    mesh.visible = this.torn < 1;
    if (!mesh.visible) return;
    const left = run.shielded && run.helper ? run.helper.left : THIN, knob = (this.material.userData['uniforms'] as Record<string, { value: number }>)['torn'];
    if (knob) knob.value = Math.max(this.torn, 0.3 * (1 - Math.min(1, left / THIN)));
    const gain = (this.material.userData['uniforms'] as Record<string, { value: number }>)['gain'];
    this.glow = Math.max(this.ctx.courier.thrust, this.glow - dt / GLOW);
    if (gain) gain.value = LEAST * (1 + (JETS - 1) * Math.min(1, this.glow * 1.5));
    const to = mesh.morphTargetInfluences!, a = jacket.length - 2, b = trousers.length - 2;
    for (let i = 0; i < a; i++) to[i] = jacket[i]!;
    for (let i = 0; i < b + 2; i++) to[a + i] = trousers[i]!;
  }
}
