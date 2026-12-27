/** Photo mode: a finger turns the lens round her, two move the frame, three lines set the glass. Nothing else is on the picture. Owner: O5. */
import type { GameContext } from '../contracts';
import { commands } from '../game/input/commands';
import { LONG, OPEN, photo, SHORT, SHUT, STOPS } from '../camera/photo';

export interface PhotoSheet { readonly el: HTMLElement; open(): void; step(): void }
const NEAR = 0.4, FAR = 60;
const part = (v: number, a: number, b: number) => Math.log(v / a) / Math.log(b / a), whole = (p: number, a: number, b: number) => a * (b / a) ** p;

export function photoSheet(context: () => GameContext, sound: (kind: 'press' | 'back' | 'shutter' | 'refused') => void, leave: () => void): PhotoSheet {
  const el = document.createElement('section'), foot = document.createElement('div'), knobs = document.createElement('div'), nav = document.createElement('nav'), say = document.createElement('p');
  el.className = 'photo';
  foot.className = 'foot';
  knobs.className = 'knobs';
  say.className = 'soft';
  const rows: Array<() => void> = [];
  const row = (name: string, read: () => number, write: (p: number) => void, text: () => string) => {
    const label = document.createElement('label'), title = document.createElement('span'), slider = document.createElement('input'), value = document.createElement('span');
    title.textContent = name;
    Object.assign(slider, { type: 'range', min: '0', max: '1', step: '0.005' });
    slider.setAttribute('aria-label', name);
    value.className = 'value';
    slider.oninput = () => { write(Number(slider.value)); };
    slider.onpointerup = slider.onpointercancel = () => { slider.blur(); };
    label.append(title, slider, value);
    knobs.append(label);
    let last = '';
    rows.push(() => {
      const p = Math.min(1, Math.max(0, read())), now = `${p.toFixed(3)} ${text()}`;
      if (now === last) return;
      last = now;
      if (document.activeElement !== slider) slider.value = p.toFixed(3);
      slider.style.setProperty('--v', `${(p * 100).toFixed(1)}%`);
      value.textContent = text();
    });
  };
  row('Lens', () => part(photo.mm, SHORT, LONG), (p) => { photo.mm = whole(p, SHORT, LONG); }, () => `${Math.round(photo.mm)} mm`);
  row('Focus', () => part(photo.focus, NEAR, FAR), (p) => { photo.onHer = false; photo.focus = whole(p, NEAR, FAR); }, () => (photo.onHer ? 'on her' : `${photo.focus < 10 ? photo.focus.toFixed(1) : Math.round(photo.focus)} m`));
  row('Aperture', () => part(photo.aperture, OPEN, SHUT), (p) => { photo.aperture = whole(p, OPEN, SHUT); }, () => `f/${photo.aperture < 10 ? photo.aperture.toFixed(1) : Math.round(photo.aperture)}`);
  // It rests on whole thirds, so that the middle is easy to find again.
  row('Light', () => 0.5 + photo.exposure / (2 * STOPS), (p) => { photo.exposure = Math.round((p - 0.5) * 2 * STOPS * 3) / 3; }, () => (photo.exposure ? `${photo.exposure > 0 ? '+' : '−'}${Math.abs(photo.exposure).toFixed(1)}` : 'as it is'));

  const button = (text: string, act: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.onclick = () => { act(); b.blur(); };
    return b;
  };
  let busy = false;
  const save = button('Save picture', () => { void take(); });
  save.className = 'go';
  nav.append(save, button('Focus on her', () => { sound('press'); photo.onHer = true; }), button('Back', () => { leave(); }));
  foot.append(knobs, nav, say);
  el.append(foot);

  async function take(): Promise<void> {
    const ctx = context();
    if (busy || !ctx.photograph) return;
    busy = true;
    sound('shutter');
    el.classList.add('taking');
    try {
      const blob = await ctx.photograph(), file = `blue-hour-${Math.floor(ctx.courier.distance)}m.png`, there = new File([blob], file, { type: 'image/png' });
      // On a phone the picture goes where the player's pictures are, else it is a download.
      if (commands.device === 'touch' && navigator.canShare?.({ files: [there] })) await navigator.share({ files: [there] });
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 20_000);
      }
      say.textContent = 'Saved';
    } catch (e) {
      // Whoever closes the share sheet has changed their mind, that is no fault.
      const changed = e instanceof DOMException && e.name === 'AbortError';
      say.textContent = changed ? '' : 'The picture could not be saved';
      if (!changed) sound('refused');
    } finally {
      busy = false;
      el.classList.remove('taking');
    }
  }

  // ---------- Fingers, mouse, keys, pad ----------
  const down = new Map<number, { x: number; y: number }>();
  let spread = 0;
  el.addEventListener('pointerdown', (e) => {
    if (e.target instanceof Element && e.target.closest('button,input,label')) return;
    commands.device = e.pointerType === 'touch' ? 'touch' : 'mouse';
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    spread = 0;
    el.setPointerCapture(e.pointerId);
    say.textContent = '';
  });
  el.addEventListener('pointermove', (e) => {
    const p = down.get(e.pointerId);
    if (!p) return;
    const x = (e.clientX - p.x) / innerHeight, y = (e.clientY - p.y) / innerHeight;
    p.x = e.clientX;
    p.y = e.clientY;
    if (down.size === 1 && !(e.buttons & 2) && !e.shiftKey) return photo.turn(x, y);
    photo.shift(x / down.size, y / down.size, innerWidth / innerHeight);
    if (down.size !== 2) return;
    const [a, b] = [...down.values()] as [{ x: number; y: number }, { x: number; y: number }], now = Math.hypot(a.x - b.x, a.y - b.y);
    if (spread > 0 && now > 0) photo.zoom(spread / now);
    spread = now;
  });
  for (const end of ['pointerup', 'pointercancel'] as const) el.addEventListener(end, (e) => { down.delete(e.pointerId); spread = 0; });
  el.addEventListener('wheel', (e) => { photo.zoom(Math.exp(Math.max(-0.3, Math.min(0.3, e.deltaY * 0.001)))); }, { passive: true });
  const KEYS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [0.04, 0], ArrowRight: [-0.04, 0], ArrowUp: [0, 0.04], ArrowDown: [0, -0.04] };
  addEventListener('keydown', (e) => {
    if (!photo.on || e.target instanceof HTMLInputElement) return;
    const k = KEYS[e.key];
    if (k) e.shiftKey ? photo.shift(-k[0], -k[1], innerWidth / innerHeight) : photo.turn(k[0], k[1]);
    else if (e.key === '+') photo.zoom(0.93);
    else if (e.key === '-') photo.zoom(1.07);
  });
  let was = 0;
  return {
    el,
    open() { down.clear(); say.textContent = ''; was = performance.now(); },
    step() {
      const now = performance.now(), dt = Math.min(0.1, (now - was) / 1000);
      was = now;
      if (commands.device === 'pad') for (const p of navigator.getGamepads?.() ?? []) {
        const x = p?.axes[2] ?? 0, y = p?.axes[3] ?? 0;
        if (Math.hypot(x, y) > 0.15) photo.turn(-x * dt * 0.7, -y * dt * 0.7);
        const near = (p?.buttons[7]?.value ?? 0) - (p?.buttons[6]?.value ?? 0);
        if (Math.abs(near) > 0.05) photo.zoom(Math.exp(-near * dt));
      }
      for (const r of rows) r();
    },
  };
}
