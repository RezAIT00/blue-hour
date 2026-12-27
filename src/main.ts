import type { BlockId, ForcedState, HazardKind, HelperKind, Quality } from './contracts';
import { afterLoss, type Loss } from './core/comeback';
import { Engine } from './core/engine';
import { describe, showFatal } from './core/errors';
import { createHarness, type DevHarness } from './core/harness';
import { moduleKeys, switchedOff } from './core/modules';

declare global {
  interface Window { __bluehour: DevHarness }
}

/**
 * Page options: ?q=low|medium|high|ultra  ?seed=7 (without it another street for every visit)  ?backend=webgl2  ?isolate=street,courier
 * ?without=fx,audio runs the grey stand-in of these modules. ?block=broomeSpring ?night=1 ?rain=1 ?hazard=hoist ?altitude=3 ?turbine=1 ?finish=1 ?jacket=1 ?helper=coil force a state.
 * ?fine=0.7 draws the scene that much smaller, ?fine lets the game choose it even while a tool measures.
 * ?debug shows module faults on screen. ?perf times the graphics card. ?harness waits for a tool to drive the clock.
 */
const params = new URLSearchParams(location.search);
const has = (name: string) => params.has(name);
const qualities: ReadonlyArray<Quality> = ['low', 'medium', 'high', 'ultra'];
const number = (name: string): number | null => (has(name) ? Number(params.get(name)) : null);

const NO_GRAPHICS = 'This browser offers neither WebGPU nor WebGL 2, and the game needs one of them. Open it in a current Chrome, Edge, Firefox or Safari. If yours is current, turn on "graphics acceleration" in its settings and update the driver of the graphics card.';

/** What this browser can draw with. Asked before anything is downloaded. A browser may know WebGPU and still find no card for it. */
async function graphics(): Promise<'webgpu' | 'webgl2' | null> {
  if (params.get('backend') !== 'webgl2' && 'gpu' in navigator) {
    try {
      if (await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })) return 'webgpu';
    } catch { /* then the older way */ }
  }
  const trial = document.createElement('canvas').getContext('webgl2');
  trial?.getExtension('WEBGL_lose_context')?.loseContext();
  return trial ? 'webgl2' : null;
}

async function start(): Promise<void> {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const boot = document.getElementById('boot')!;
  const status = boot.querySelector<HTMLElement>('[data-status]')!;
  const bar = boot.querySelector<HTMLElement>('[data-bar]')!;
  const means = await graphics();
  if (!means) throw new NoGraphics(lostLately() ? LOST_LATELY : NO_GRAPHICS);
  const forceWebGL = means === 'webgl2';
  const asked = params.get('q') as Quality | null;
  const chosen = asked && qualities.includes(asked) ? asked : fromSettings(forceWebGL);
  // Nobody has chosen: the engine measures the card. A tool that did not ask gets what it always got.
  const quality = chosen ?? (has('harness') ? 'high' : null);

  for (const name of params.get('without')?.split(',') ?? []) {
    const key = moduleKeys.find((k) => k === name);
    if (!key) throw new Error(`?without=: no module "${name}". Known: ${moduleKeys.join(', ')}`);
    switchedOff.add(key);
  }
  const forced: Partial<ForcedState> = {
    night: number('night'), rain: number('rain'), altitude: number('altitude'), block: params.get('block') as BlockId | null, hazard: params.get('hazard') as HazardKind | null,
    turbine: number('turbine'), finish: number('finish'), jacket: number('jacket'), helper: params.get('helper') as HelperKind | null,
  };
  const engine = await Engine.boot({
    canvas, forceWebGL, quality, atMost: read<{ atMost?: Quality }>(CARD).atMost ?? null, forced,
    seed: has('seed') || has('harness') ? Number(params.get('seed') ?? 1) >>> 0 : newStreet(),
    debug: has('debug') || has('harness') || import.meta.env.DEV,
    // A tool that measures wants the same number of dots every time.
    fineness: has('fine') ? Number(params.get('fine')) || 'auto' : has('harness') || has('perf') ? 1 : 'auto',
    onStatus(text, share) {
      status.textContent = text;
      bar.style.width = `${Math.round(share * 100)}%`;
      boot.style.setProperty('--soft', (1 - share).toFixed(2)); // the street behind it comes into focus
    },
    onLost: comeBack,
  });

  // An older wish in the address must not beat the new one at the next visit.
  engine.events.on('qualityRequested', () => { if (has('q') && !forceWebGL) { const url = new URL(location.href); url.searchParams.delete('q'); history.replaceState(null, '', url); } });
  engine.onLowered = (atMost) => { try { localStorage.setItem(CARD, JSON.stringify({ atMost })); } catch { /* then it is found out again next time */ } };
  const driver = { manual: has('harness') };
  window.__bluehour = createHarness(engine, ready, driver);
  if (has('perf')) engine.measureGpu(true);
  if (has('isolate')) engine.isolate(params.get('isolate')!.split(','));

  addEventListener('resize', () => engine.resize());
  let last = 0;
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    if (driver.manual) {
      last = 0;
      return;
    }
    if (last > 0) {
      engine.noteInterval(now - last);
      engine.frame((now - last) / 1000, true);
    } else engine.frame(1 / 60, true);
    last = now;
  };
  // A hidden tab stops the display clock. Do not count the time away as one long picture.
  document.addEventListener('visibilitychange', () => { last = 0; });
  requestAnimationFrame(tick);
  if (driver.manual) boot.hidden = true;
  else {
    // The name stays where it is, the street behind it begins to move.
    boot.classList.add('gone');
    setTimeout(() => { if (boot.classList.contains('gone')) boot.hidden = true; }, 750);
  }
  canvas.focus();
}

/** The card is gone. What she has earned is kept, so the page starts afresh, at once or as soon as somebody looks at it again. */
function comeBack(quality: Quality): void {
  let before: Loss | null = null;
  try { before = JSON.parse(sessionStorage.getItem(LOST) ?? 'null') as Loss | null; } catch { /* the first time then */ }
  const { next, what } = afterLoss(before, Date.now()), less = qualities[Math.max(0, qualities.indexOf(quality) - 1)]!;
  let noted = false, address = location.href;
  try {
    sessionStorage.setItem(LOST, JSON.stringify(next));
    noted = true;
    if (what === 'lower') {
      address = withQuality(less); // also when the player had chosen more
      localStorage.setItem(CARD, JSON.stringify({ atMost: less }));
    }
  } catch { /* without a note this could go round for ever */ }
  if (what === 'stop' || !noted) {
    showFatal('The graphics card stopped', 'Reload the page to play on. If it happens again, choose a lower quality in the settings, or close other programs that use the graphics card.');
    return;
  }
  curtain('The graphics card stopped. One moment');
  const again = () => { if (!document.hidden) go(address); };
  document.addEventListener('visibilitychange', again);
  setTimeout(again, 1200);
}
const LOST = 'bluehour.lost';
const LOST_LATELY = 'The graphics card stopped several times, and this browser now keeps the page away from it. Close the browser, open it again, and choose Low in the settings.';
/** A browser refuses WebGL to a page that has lost the card twice. That is another story than a browser without it. */
function lostLately(): boolean {
  try { return Date.now() - ((JSON.parse(sessionStorage.getItem(LOST) ?? 'null') as Loss | null)?.at ?? 0) < 10 * 60_000; } catch { return false; }
}
/** This page with that quality. Named in the address only where the settings alone would lead to another one. */
function withQuality(quality: Quality): string {
  const url = new URL(location.href);
  if (fromSettings(window.__bluehour.engine.options.forceWebGL) === quality) url.searchParams.delete('q');
  else url.searchParams.set('q', quality);
  return url.href;
}
/** To the same address a browser goes only by loading again. */
const go = (address: string): void => (address === location.href ? location.reload() : location.replace(address));
/** What the settings ask for. With WebGL 2 there is only Low: more shaders at once and Windows takes the card away (tiers.mjs --backend webgl2). */
const fromSettings = (webGL: boolean): Quality | null => (webGL ? 'low' : keptQuality());
function curtain(text: string): void {
  const boot = document.getElementById('boot')!;
  boot.hidden = false;
  boot.classList.remove('gone');
  boot.querySelector('[data-status]')!.textContent = text;
}

class NoGraphics extends Error {}
const newStreet = () => 2 + crypto.getRandomValues(new Uint32Array(1))[0]! % 999_998;
/** What this browser has kept for us. One that keeps nothing says null or throws. */
function read<T extends object>(key: string): Partial<T> {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}) as Partial<T>;
  } catch { return {}; }
}
/** The best quality this card has not failed at (src/core/tier.ts). */
const CARD = 'bluehour.card';
/** What the player chose last time. O5 keeps the settings under this name. */
function keptQuality(): Quality | null {
  const { quality } = read<{ quality: Quality }>('bluehour.settings');
  return quality && qualities.includes(quality) ? quality : null;
}

let resolveReady!: () => void;
let rejectReady!: (e: unknown) => void;
const ready = new Promise<void>((resolve, reject) => {
  resolveReady = resolve;
  rejectReady = reject;
});
ready.catch(() => {});
(window as unknown as { __bluehourReady: Promise<void> }).__bluehourReady = ready;

start().then(resolveReady, (error: unknown) => {
  console.error(error);
  showFatal('The game could not start', error instanceof NoGraphics ? error.message : describe(error));
  rejectReady(error);
});
