/** A pad presses buttons in the menus and flies with the same buttons. What closes a sheet must not start a run. Owner: O5. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameContext, InputState } from '../../contracts';
import { Steer } from '../../ui/steer';
import { create } from './index';
import { commands } from './commands';

const buttons = Array.from({ length: 17 }, () => ({ pressed: false })), on: Record<string, (e: unknown) => void> = {}, sheet = { querySelectorAll: () => [] } as unknown as HTMLElement;
let now = 0, hit: (e: { forgiven: boolean }) => void = () => {};
const out = { audio: {} } as { -readonly [K in keyof InputState]: InputState[K] }, run = { phase: 'over' };

beforeEach(() => {
  now = 1000;
  for (const b of buttons) b.pressed = false;
  const listen = (name: string, f: (e: unknown) => void) => { on[name] = f; };
  vi.stubGlobal('navigator', { getGamepads: () => [{ connected: true, buttons, axes: [0, 0] }] });
  vi.stubGlobal('addEventListener', listen);
  vi.stubGlobal('document', { addEventListener: listen, activeElement: null });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('HTMLInputElement', class {});
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  commands.resume();
  commands.device = 'pad';
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function atTheEnd() {
  const input = create();
  await input.init({ run, events: { on: (_: string, f: typeof hit) => { hit = f; } } } as unknown as GameContext);
  on.gamepadconnected!({});
  hit({ forgiven: false });
  now += 5000;
  return input;
}

it('B closes the settings at the end and does not fly again, the next press does', async () => {
  const input = await atTheEnd(), steer = new Steer();
  steer.step(sheet, () => {});
  steer.step(sheet, () => {}); // nothing down, so the next one is fresh
  commands.paused = commands.menu = true;
  buttons[1]!.pressed = true;
  steer.step(sheet, () => commands.resume());
  expect(commands.paused).toBe(false);
  for (let i = 0; i < 200; i++) { now += 8; input.sample(out); expect(out.confirm).toBe(false); expect(out.burn).toBe(false); }
  buttons[1]!.pressed = false;
  input.sample(out);
  buttons[0]!.pressed = true;
  input.sample(out);
  expect(out.confirm).toBe(true);
});

it('the same when the step sees the button before the picture does', async () => {
  const input = await atTheEnd(), steer = new Steer();
  steer.step(sheet, () => {});
  steer.step(sheet, () => {});
  commands.paused = commands.menu = true;
  buttons[1]!.pressed = true;
  input.sample(out);
  steer.step(sheet, () => commands.resume());
  for (let i = 0; i < 200; i++) { now += 8; input.sample(out); expect(out.confirm).toBe(false); }
});
