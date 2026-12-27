/**
 * One button: Space, W, arrow up, the mouse, a finger, or any face or shoulder button of a pad. Owner: O5.
 * Events only note what happened; `sample` hands it to the next step. A tap shorter than a step still counts.
 */
import type { GameContext, InputModule } from '../../contracts';
import { commands } from './commands';

const BURN = new Set(['Space', 'KeyW', 'ArrowUp', 'Enter']);
/** Seconds after the hit in which a last desperate press does not start again. One that comes a little early and is held does, as soon as they are over. */
const AGAIN_AFTER = 0.65, EARLY = 0.4;
const steered = typeof navigator !== 'undefined' && navigator.webdriver;

export function create(): InputModule {
  const held = new Set<string>();
  let ctx: GameContext | null = null, tapped = false, wasDown = false, pads = 0, padStart = false, stoppedAt = 0, pressedAt = 0;
  const audio = { all: 1, music: 1, effects: 1 }, stop = new AbortController();

  const press = (id: string) => {
    if (held.has(id)) return;
    held.add(id);
    tapped = true;
  };
  const letGo = () => { held.clear(); tapped = false; };
  const away = () => {
    letGo();
    if (ctx?.run.phase === 'flying') commands.pause();
  };
  const readPad = (): boolean => {
    if (pads === 0) return false;
    let down = false;
    for (const p of navigator.getGamepads?.() ?? []) {
      if (!p?.connected) continue;
      for (let i = 0; i < Math.min(8, p.buttons.length); i++) down ||= p.buttons[i]!.pressed;
      const start = p.buttons[9]?.pressed ?? false;
      if (start && !padStart) commands.paused ? commands.goOn(ctx?.run.phase === 'flying') : commands.pause();
      padStart = start;
      // The cross and the stick do not fly, but they tell that a pad is in the hand: from then on it can choose.
      let chooses = Math.abs(p.axes[0] ?? 0) > 0.6 || Math.abs(p.axes[1] ?? 0) > 0.6;
      for (let i = 12; i < Math.min(16, p.buttons.length); i++) chooses ||= p.buttons[i]!.pressed;
      if (down || start || chooses) commands.device = 'pad';
    }
    return down;
  };

  return {
    name: 'input',
    async init(c) {
      ctx = c;
      const signal = { signal: stop.signal };
      c.events.on('hit', ({ forgiven }) => { if (!forgiven) stoppedAt = performance.now(); });
      if (matchMedia('(pointer: coarse)').matches) commands.device = 'touch';
      addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
          // One step back: out of the workshop or the photo first, then out of the pause.
          if (commands.menu) commands.menu = false;
          else if (commands.paused) commands.goOn(ctx?.run.phase === 'flying');
          else if (ctx?.run.phase === 'flying') commands.pause();
          return;
        }
        // Buttons and links are pressed with the same keys, and arrow up turns a slider up.
        if (!BURN.has(e.code) || e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement || (e.target instanceof HTMLInputElement && e.code === 'ArrowUp')) return;
        e.preventDefault();
        commands.device = 'keys';
        if (!e.repeat) press(e.code);
      }, signal);
      addEventListener('keyup', (e) => { held.delete(e.code); }, signal);
      addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || (e.target instanceof Element && e.target.closest('a,button,input'))) return;
        commands.device = e.pointerType === 'touch' ? 'touch' : 'mouse';
        press(`pointer${e.pointerId}`);
      }, signal);
      for (const end of ['pointerup', 'pointercancel'] as const) addEventListener(end, (e) => { held.delete(`pointer${e.pointerId}`); }, signal);
      addEventListener('blur', (e) => { steered && e.isTrusted ? letGo() : away(); }, signal);
      document.addEventListener('visibilitychange', () => { document.hidden ? away() : letGo(); }, signal);
      addEventListener('gamepadconnected', () => { pads++; }, signal);
      addEventListener('gamepaddisconnected', () => { pads = Math.max(0, pads - 1); if (commands.device === 'pad') away(); }, signal);
      const never = { signal: stop.signal, passive: false }, no = (e: Event) => { e.preventDefault(); };
      for (const name of ['contextmenu', 'gesturestart', 'dblclick', 'selectstart']) document.addEventListener(name, no, never);
      document.addEventListener('touchmove', (e) => { if (!(e.target instanceof HTMLInputElement) && !(e.target instanceof Element && e.target.closest('.pause,.over,.shop'))) e.preventDefault(); }, never);
    },
    sample(out) {
      const pad = readPad();
      if (!pad) commands.spent = false;
      const down = (pad && !commands.spent) || held.size > 0 || tapped, fresh = down && !wasDown, phase = ctx?.run.phase, resumes = commands.paused && fresh && !commands.menu;
      if (fresh) pressedAt = commands.paused || commands.menu ? 0 : performance.now(); // what closes a sheet does not start a run
      wasDown = down;
      tapped = false;
      if (resumes) commands.resume();
      out.pause = commands.paused;
      out.burn = down && !commands.paused;
      // In flight a press is only the burn: the engine would begin a new run with it.
      out.confirm = commands.takeStart() || (!commands.paused && !commands.menu && ((fresh && !resumes && phase === 'ready') || (down && phase === 'over' && pressedAt - stoppedAt > EARLY * 1000 && performance.now() - stoppedAt > AGAIN_AFTER * 1000)));
      out.home = commands.takeHome();
      audio.all = commands.volume.all;
      audio.music = commands.volume.music;
      audio.effects = commands.volume.effects;
      out.audio = audio;
    },
    dispose() { stop.abort(); },
  };
}
