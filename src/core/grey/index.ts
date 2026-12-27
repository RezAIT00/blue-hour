/**
 * Grey stand-ins. Each runs until the folder of its owner has an index.ts, and again if that one cannot be created. They keep every shared
 * state alive, so that nobody waits for anybody. They are no design: whoever replaces one is free, except for the contract.
 */
import { Object3D, Vector3 } from 'three';
import type { FxModule, GameModule, InputModule, WorldModule } from '../../contracts';

export { camera } from './camera';
export { courier } from './courier';
export { game } from './game';
export { light } from './light';
export { machines } from './machines';
export { street } from './street';

const base = (name: string) => ({ name, init: async () => {}, dispose: () => {} });
export const plain = (name: string): GameModule => base(name);
export const world = (name: string): WorldModule => ({ ...base(name), prepare: async () => new Object3D(), release: () => {} });

export const input = (): InputModule => {
  let burn = false, confirm = false, pause = false;
  return {
    ...base('input'),
    async init() {
      const keys = new Set(['Space', 'ArrowUp', 'KeyW']);
      addEventListener('keydown', (e) => {
        if (keys.has(e.code)) { burn = confirm = true; e.preventDefault(); }
        if (e.code === 'KeyP' && !e.repeat) pause = !pause;
      });
      addEventListener('keyup', (e) => { if (keys.has(e.code)) burn = confirm = false; });
      addEventListener('pointerdown', () => { burn = confirm = true; });
      for (const end of ['pointerup', 'pointercancel', 'blur'] as const) addEventListener(end, () => { burn = confirm = false; });
    },
    sample(out) {
      out.burn = burn;
      out.confirm = confirm;
      out.pause = pause;
    },
  };
};

export const ui = (): GameModule => {
  const line = typeof document === 'undefined' ? null : document.createElement('div');
  return {
    ...base('ui'),
    async init() {
      if (!line) return;
      line.style.cssText = 'position:absolute;left:24px;top:20px;font:600 20px/1.3 system-ui;color:#fff;text-shadow:0 1px 3px #000';
      document.getElementById('ui')?.append(line);
    },
    render(ctx) {
      if (!line) return;
      const { run, courier } = ctx;
      const text = run.phase === 'ready' ? 'Hold to rise' : `${Math.floor(courier.distance)} m   ${run.tokens}${run.phase === 'over' ? '   again' : ''}`;
      if (line.textContent !== text) line.textContent = text;
    },
  };
};

export const fx = (): FxModule => {
  const wind = new Vector3(0.4, 0, 0.9), centre = new Vector3();
  const downwash = { centre, strength: 0, radius: 1.5, surface: 'asphalt' as const };
  return {
    ...world('fx'),
    air: {
      wind, downwash,
      velocityAt(x, y, z, out) {
        const dx = x - centre.x, dz = z - centre.z, r = Math.hypot(dx, dz), push = downwash.strength * 14 * Math.exp(-((r / 2.4) ** 2)) * Math.max(0, 1 - Math.max(0, y - centre.y) / 3);
        return out.copy(wind).add({ x: (dx / Math.max(r, 0.1)) * push, y: 0, z: (dz / Math.max(r, 0.1)) * push });
      },
    },
    simulate(ctx) {
      const { courier: c } = ctx;
      centre.set(c.position.x, c.position.y - c.altitude, c.position.z);
      downwash.strength = c.thrust * Math.max(0, 1 - c.altitude / 6) ** 1.5;
      downwash.radius = 1.2 + c.altitude * 0.5;
    },
  };
};
