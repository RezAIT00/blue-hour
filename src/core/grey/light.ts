import { ACESFilmicToneMapping, Color, DirectionalLight, Fog, HemisphereLight } from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import type { LightModule } from '../../contracts';

/** Blue sky, one soft light, no reflections. */
export const light = (): LightModule => {
  const materials = new Map<string, MeshStandardNodeMaterial>();
  const state = { night: 0, sky: 1, lamps: 1, wetness: 1, rain: 0, exposure: 1 };
  return {
    name: 'light',
    async init({ scene, renderer }) {
      scene.background = new Color(0x27466f);
      scene.fog = new Fog(0x27466f, 60, 320);
      const sun = new DirectionalLight(0xbfd4ff, 0.8);
      sun.position.set(-3, 8, 4);
      scene.add(new HemisphereLight(0x86a9e0, 0x3a322a, 2.2), sun);
      renderer.toneMapping = ACESFilmicToneMapping;
    },
    render(ctx) {
      state.night = ctx.forced.night ?? ctx.run.night;
      state.rain = ctx.forced.rain ?? ctx.run.rain;
    },
    dispose() {},
    light: state,
    materials: {
      get({ key, id, params, maps }) {
        let m = materials.get(key);
        if (!m) {
          const glow = id === 'emitter' || id === 'lampGlass';
          materials.set(key, (m = new MeshStandardNodeMaterial({ color: params?.['color'] ?? 0x888888, roughness: 0.6, emissive: glow ? (params?.['color'] ?? 0xffb060) : 0, emissiveIntensity: glow ? 1.6 : 0 })));
          m.name = key;
          if (maps) {
            m.map = maps.baseColor ?? null;
            m.normalMap = maps.normal ?? null;
            m.aoMap = m.roughnessMap = m.metalnessMap = maps.orm ?? null;
            if (maps.orm) m.roughness = m.metalness = 1;
            if (maps.baseColor && params?.['color'] === undefined) m.color.set(0xffffff);
          }
        }
        return m;
      },
    },
    draw: (ctx) => ctx.renderer.render(ctx.scene, ctx.camera),
    compile: (ctx, object) => ctx.renderer.compileAsync(object ?? ctx.scene, ctx.camera, object ? ctx.scene : null).then(() => {}),
  };
};
