// The material library. Every lit surface of the game comes from here, so that all of them stand in one light. What each id takes: README.md.
import type { NodeMaterial } from 'three/webgpu';
import type { MaterialId, MaterialLibrary, MaterialRequest } from '../contracts';
import { emitter, glass } from './clear';
import { ground, isGround } from './ground';
import { links } from './links';
import { Knobs } from './shared';
import { isSolid, solid } from './solid';
import { type N, t } from './tsl';

const hers = new Set<MaterialId>(['canvas', 'webbing', 'leather', 'helmet', 'visor', 'titanium']);

/** How much of the light from behind their edge sends on. */
const NAP: Partial<Record<MaterialId, number>> = { canvas: 0.5, webbing: 0.6, leather: 0.6, helmet: 0.5, titanium: 0.25, visor: 0, emitter: 0, lampGlass: 0 };

export function create(): MaterialLibrary {
  const cache = new Map<string, { material: NodeMaterial; id: MaterialId }>();
  return {
    get(request: MaterialRequest) {
      const known = cache.get(request.key), { id } = request;
      if (known) {
        if (known.id !== id) throw new Error(`material key "${request.key}" is already a ${known.id}, not a ${id}. Use another key.`);
        return known.material;
      }
      const knobs = new Knobs(request);
      const material = isGround(id) ? ground(request, knobs) : isSolid(id) ? solid(request, knobs) : id === 'emitter' || id === 'lampGlass' ? emitter(request, knobs) : glass(request, knobs);
      material.name = request.key;
      material.fog = false;
      if (request.baked) material.userData['baked'] = request.baked;
      if (hers.has(id) || request.key.startsWith('courier.')) {
        material.userData['hers'] = true;
        const share = NAP[id] ?? 0.4, lit = material as NodeMaterial & N;
        if (share > 0 && !material.transparent) {
          // Asked when the shader is written: by then the light is there. None of it gets into a cuff, a collar or a hem: the sheet says where that is.
          const open = (lit['aoNode'] as N | null) ?? t.float(1), rim = t.Fn(() => links.ambient.rim(share).mul(open.mul(open)))();
          lit.emissiveNode = lit.emissiveNode ? lit.emissiveNode.add(rim) : rim;
        }
      }
      material.userData['uniforms'] = knobs.uniforms;
      material.userData['id'] = id;
      cache.set(request.key, { material, id });
      return material;
    },
  };
}
