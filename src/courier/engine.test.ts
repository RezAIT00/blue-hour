// The machines hang where they were built: on her pack, both sides alike, in both finishes.
// @ts-expect-error node has no types in this project
import { readFileSync } from 'node:fs';
import { type Bone, Group, MeshBasicMaterial, type Object3D, type SkinnedMesh, Vector3 } from 'three';
import type { NodeMaterial } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { describe, expect, it } from 'vitest';
import type { GameContext } from '../contracts';
import { Engine, MACHINES } from './engine';

const file = async (url: string) => { const b = readFileSync(`public/${url}`); await MeshoptDecoder.ready; const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, ''); return { scene: g.scene, animations: g.animations }; };

describe('the machines of the workshop', () => {
  it('hang on her pack, and the wheels turn', async () => {
    const { scene } = await file('courier/wren.glb'), world = new Group(), bones = new Map<string, Object3D>(), metal = new MeshBasicMaterial(), rough = { value: 0 }, made: number[] = [];
    metal.userData['uniforms'] = { roughness: rough };
    world.add(scene);
    scene.traverse((o) => { if ((o as Bone).isBone) bones.set(o.name, o); });
    const engine = new Engine({ assets: { gltf: file } } as unknown as GameContext, scene, [bones.get('pack')!, bones.get('nozzleL')!, bones.get('nozzleR')!], metal as unknown as NodeMaterial);
    const hang = (): SkinnedMesh[] => { const out: SkinnedMesh[] = []; scene.traverse((o) => { if (/^engine/.test(o.name)) out.push(o as SkinnedMesh); }); return out; };
    const v = new Vector3(), box = (m: SkinnedMesh) => { world.updateMatrixWorld(true); m.skeleton.update(); const a = [9, 9, 9, -9, -9, -9]; for (let i = 0; i < m.geometry.getAttribute('position').count; i += 3) { m.getVertexPosition(i, v); m.localToWorld(v); [v.x, v.y, v.z].forEach((x, k) => { a[k] = Math.min(a[k]!, x); a[k + 3] = Math.max(a[k + 3]!, x); }); } return a; };
    for (let k = 0; k < MACHINES; k++) {
      await engine.load(k, 'first');
      for (const finish of [0, 1]) {
        engine.show(k, finish, 1, 1 / 60);
        made.push(rough.value);
        const seen = hang().filter((m) => m.visible);
        expect(seen.length).toBe(1);
        const m = seen[0]!, b = box(m);
        expect(m.name).toBe(`engine${k}`);
        expect(m.geometry.getAttribute('color').count).toBe(m.geometry.getAttribute('position').count);
        expect(m.geometry.getAttribute('color_1')).toBeUndefined();
        // Between her hips and the top of her helmet, behind her, as wide on the left as on the right.
        expect(Math.abs(b[0]! + b[3]!)).toBeLessThan(0.02);
        expect(b[3]! - b[0]!).toBeGreaterThan(0.36); expect(b[3]! - b[0]!).toBeLessThan(0.6);
        expect(b[1]).toBeGreaterThan(0.85); expect(b[4]).toBeLessThan(1.52); expect(b[2]).toBeGreaterThan(0.1);
      }
      const near = hang().find((m) => m.visible)!, far = near.userData['coarse'];
      expect(far.index.count).toBeLessThan(near.geometry.index!.count / 8);
    }
    expect(made).toEqual([1, 0.9, 1.3, 0.72, 0.95, 0.8]);
  });
});
