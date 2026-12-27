// Keys, mouse, finger and pad: each flies the same run at 30, 60 and 144 pictures a second, and each goes once through every screen. Through the queue:
//   $Q node src/ui/tools/hands.mjs [--devices keys,mouse,touch,pad] [--rates 30,60,144] [--part flights|screens]
// Keys, mouse and finger are events of the browser itself. No browser lets a tool press a pad: there `navigator.getGamepads` is ours, everything behind it is the game's.
import fs from 'node:fs';
import path from 'node:path';
import { list, parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';

const args = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname), devices = list(args.devices ?? 'keys,mouse,touch,pad'), rates = list(args.rates ?? '30,60,144').map(Number);
const view = await openView(root, args.as ?? 'O5', 'hands'), { server, url } = await serve(root, view.dir, {}), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders/O5') });
// The line of the film with every press on a whole picture of the slowest rate (4 steps), then a free hand until something stops her.
const presses = [];
{
  let at = 0;
  for (const part of fs.readFileSync(path.join(root, 'src/game/tools/film-g1.txt'), 'utf8').trim().split(',')) {
    if (!part) continue;
    const [n, what] = part.split(':');
    if (what.includes('B') && Math.round((at + Number(n)) / 4) > Math.round(at / 4)) presses.push([Math.round(at / 4) * 4, Math.round((at + Number(n)) / 4) * 4]);
    at += Number(n);
  }
}
const W = 960, H = 540;
let bad = 0;
const fail = (text) => { bad++; console.log(`  WRONG: ${text}`); };

/** What a hand does with each device. `down` and `up`: the one button. `press(name)`: a button of a screen. */
function hand(kind, page, cdp) {
  const frames = (n = 1) => page.evaluate((k) => window.__bluehour.step(k), n);
  const pad = async (button, on) => { await page.evaluate(([b, v]) => { window.hands.buttons[b].pressed = v; }, [button, on]); };
  const tapPad = async (button) => { await pad(button, true); await frames(2); await pad(button, false); await frames(2); };
  const middle = async (what) => { const b = await what.boundingBox(); if (!b) throw new Error('nothing to touch'); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
  const chosen = (e) => e.evaluate((x) => x === document.activeElement);
  const here = (name) => page.locator('#ui section.on').getByRole(name === 'Sound' ? 'slider' : 'button', { name }).first();
  const walk = async (name, next) => { const goal = here(name); for (let i = 0; i < 40; i++) { if (await chosen(goal)) return; await next(); } throw new Error(`${kind} does not reach "${name}"`); };
  const of = {
    keys: {
      down: () => page.keyboard.down('Space'), up: () => page.keyboard.up('Space'),
      press: async (name) => { await walk(name, () => page.keyboard.press('Tab')); await page.keyboard.press('Enter'); },
      pause: () => page.keyboard.press('Escape'), back: () => page.keyboard.press('Escape'),
      quieter: async () => { await walk('Sound', () => page.keyboard.press('Tab')); await page.keyboard.press('ArrowLeft'); },
    },
    mouse: {
      down: async () => { await page.mouse.move(W * 0.5, H * 0.4); await page.mouse.down(); }, up: () => page.mouse.up(),
      press: (name) => here(name).click(), pause: () => page.locator('#ui .halt').click(), back: () => here('Back').click(),
      quieter: async () => { const b = await here('Sound').boundingBox(); await page.mouse.click(b.x + b.width * 0.5, b.y + b.height / 2); },
    },
    touch: {
      down: () => touch('touchStart', [[W * 0.5, H * 0.4]]), up: () => touch('touchEnd', []),
      press: async (name) => { await touch('touchStart', [await middle(here(name))]); await touch('touchEnd', []); },
      pause: async () => { await touch('touchStart', [await middle(page.locator('#ui .halt'))]); await touch('touchEnd', []); },
      back: async () => { await touch('touchStart', [await middle(here('Back'))]); await touch('touchEnd', []); },
      quieter: async () => { const b = await here('Sound').boundingBox(); await touch('touchStart', [[b.x + b.width * 0.5, b.y + b.height / 2]]); await touch('touchEnd', []); },
    },
    pad: {
      down: () => pad(0, true), up: () => pad(0, false),
      press: async (name) => { await walk(name, () => tapPad(13)); await tapPad(0); },
      pause: () => tapPad(9), back: () => tapPad(1),
      quieter: async () => { await walk('Sound', () => tapPad(13)); await tapPad(14); },
    },
  }[kind];
  return { ...of, frames };
}

async function flights(kind, page, h) {
  const rows = [];
  for (const rate of rates) {
    await page.evaluate(async (dt) => {
      const g = window.__bluehour, e = g.engine;
      await g.wait(1);
      g.bot(false);
      window.hands.seen = [];
      window.hands.hit = null;
      window.hands.off?.();
      window.hands.off = e.ctx.events.on('hit', ({ kind }) => { window.hands.hit ??= { step: e.clock.info.frame, metre: e.ctx.courier.distance, kind }; });
      window.hands.pictures = 0;
      // Runs pictures of this rate until the clock stands at that step. `true` when she is no longer in flight.
      window.hands.until = async (step) => {
        while (e.clock.info.frame < step) {
          e.frame(dt);
          window.hands.pictures++;
          await e.chunks.settled();
          await e.gpuIdle();
          if (e.ctx.run.phase === 'flying' && e.clock.info.frame % 60 === 0) { const c = e.ctx.courier; window.hands.seen[e.clock.info.frame / 60] = `${c.distance.toFixed(6)} ${c.altitude.toFixed(6)}`; }
          if (e.ctx.run.phase === 'over') return true;
        }
        if (e.clock.info.frame !== step) throw new Error(`the clock went past step ${step} to ${e.clock.info.frame}`);
        return false;
      };
      await window.hands.until(40);
    }, 1 / rate);
    // The film begins with a run along the road: the first press sends her off.
    await h.down(); await page.evaluate(() => window.hands.until(44)); await h.up();
    let over = false;
    for (const [from, to] of [...presses, [1e6, 1e6]]) {
      if (from < 8) continue;
      over = await page.evaluate((s) => window.hands.until(s), 40 + from);
      if (over) break;
      await h.down();
      over = await page.evaluate((s) => window.hands.until(s), 40 + to);
      await h.up();
      if (over) break;
    }
    const r = await page.evaluate(() => { const e = window.__bluehour.engine, { run, courier } = e.ctx; return { phase: run.phase, ...(window.hands.hit ?? { metre: courier.distance, step: e.clock.info.frame, kind: 'nothing' }), checks: run.tokens, parcels: run.deliveries, seen: window.hands.seen, pictures: window.hands.pictures }; });
    rows.push({ rate, ...r });
    console.log(`${kind} ${rate} a second: ${r.pictures} pictures, stopped by ${r.kind} at step ${r.step}, ${r.metre.toFixed(6)} m, ${r.checks} claim checks, ${r.parcels} parcels, ${presses.length} presses planned`);
  }
  return rows;
}

async function screens(kind, page, h) {
  const state = () => page.evaluate(() => { const e = window.__bluehour.engine; return { phase: e.ctx.run.phase, on: document.querySelector('#ui section.on')?.className.replace(/sheet | ?on/g, '').trim() ?? '', metre: e.ctx.courier.distance, burning: e.ctx.courier.burning, sound: JSON.parse(localStorage.getItem('bluehour.settings') ?? '{}').all ?? 1, turbine: e.ctx.courier.loadout?.turbine ?? null }; });
  const until = async (what, good, frames = 1) => { for (let i = 0; i < 400; i++) { const s = await state(); if (good(s)) { console.log(`  ${kind}: ${what}`); return s; } await h.frames(frames); if (i > 40 && frames === 1) await page.waitForTimeout(10); } fail(`${kind}: ${what} did not come, ${JSON.stringify(await state())}`); throw new Error('stopped'); };
  const press = async (name, what, good) => { await h.press(name); return until(what, good); };
  await page.evaluate(async () => { localStorage.setItem('bluehour.kept', JSON.stringify({ metres: 912, checks: 342, done: ['two-windows'] })); localStorage.removeItem('bluehour.settings'); });
  await page.reload();
  await page.waitForFunction(() => '__bluehourReady' in window);
  await page.evaluate(async () => { await window.__bluehourReady; await window.__bluehour.wait(1); window.__bluehour.bot(false); window.hands.plug(); });
  await h.frames(4);
  await until('stands at the start line', (s) => s.phase === 'ready' && s.on === 'title');
  await press('Workshop', 'in the workshop', (s) => s.on === 'shop');
  await h.press('Foundry Twin'); await h.frames(4);
  await h.press('Jobs'); await h.frames(4);
  if (!await page.locator('#ui .jobs').isVisible()) fail(`${kind}: the jobs are not shown`);
  await h.back();
  await until('back at the start line', (s) => s.on === 'title');
  await h.frames(6);
  await h.down(); await until('off she goes with one press', (s) => s.phase === 'flying' && s.on === 'play' && s.burning); await h.frames(20); await h.up(); await h.frames(10);
  await h.pause(); const stood = await until('paused', (s) => s.on === 'pause');
  await h.quieter(); await h.frames(3);
  const { sound } = await state();
  if (!(sound < 1)) fail(`${kind}: the sound is still ${sound}`); else console.log(`  ${kind}: sound at ${sound}`);
  await press('Take a picture', 'photo mode', (s) => s.on === 'photo');
  await h.back(); await until('back in the pause', (s) => s.on === 'pause');
  const still = await press('Go on', 'waits for the button', (s) => s.on === 'play');
  await h.frames(20);
  if (still.metre !== stood.metre || (await state()).metre !== stood.metre) fail(`${kind}: she flew on in the pause, ${stood.metre} to ${(await state()).metre}`);
  await h.down(); await until('flies on with the jets burning', (s) => s.burning && s.metre > stood.metre); await h.up();
  await until('stopped by something', (s) => s.on === 'over', 6);
  await page.waitForTimeout(600); await h.frames(2);
  await h.down(); await h.frames(2); await h.up(); await until('flies again after one press', (s) => s.phase === 'flying' && s.metre < 40);
  await until('stopped again', (s) => s.on === 'over', 6);
  await page.waitForTimeout(600); await h.frames(2);
  await press('Take a picture', 'photo mode from the end', (s) => s.on === 'photo');
  await h.back(); await until('back at the end', (s) => s.on === 'over');
  await press('Settings', 'settings from the end', (s) => s.on === 'pause');
  await h.back(); await until('back at the end', (s) => s.on === 'over');
  await press('Workshop', 'at the bench after a run', (s) => s.on === 'shop' && s.phase === 'ready');
  await press('Fly', 'off from the bench', (s) => s.phase === 'flying');
}

try {
  for (const touch of [false, true]) {
    const mine = devices.filter((d) => (d === 'touch') === touch);
    if (!mine.length) continue;
    const { page, problems } = await openGame(browser, url, {
      width: W, height: H, touch, query: new URLSearchParams({ harness: '', q: args.q ?? 'low', seed: '1' }),
      opened: (p) => p.addInitScript(() => {
        const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), pad = { connected: true, index: 0, id: 'a pad of the tool', mapping: 'standard', buttons, axes: [0, 0, 0, 0], timestamp: 0 };
        window.hands = { buttons, plug: () => {} };
        window.hands.usePad = () => { navigator.getGamepads = () => [pad]; dispatchEvent(new Event('gamepadconnected')); };
      }),
    });
    const cdp = await page.context().newCDPSession(page);
    const all = [];
    for (const kind of mine) {
      const h = hand(kind, page, cdp);
      if (kind === 'pad') await page.evaluate(() => window.hands.usePad());
      if (args.part !== 'screens') all.push(...(await flights(kind, page, h)).map((r) => ({ ...r, hand: kind })));
      if (args.part !== 'flights') {
        await page.addInitScript((k) => { if (window.hands) window.hands.plug = k === 'pad' ? window.hands.usePad : () => {}; }, kind);
        try { await screens(kind, page, h); } catch (e) { fail(`${kind}: ${String(e.message).split('\n')[0]}`); }
      }
    }
    for (const r of all) {
      const a = all[0], from = r.seen.findIndex((v, i) => v !== a.seen[i]);
      if (r.step !== a.step || r.metre !== a.metre || from >= 0) fail(`${r.hand} at ${r.rate} flew another run than ${a.hand} at ${a.rate}: ${from < 0 ? 'other end' : `from step ${from * 60} on`}, ${r.metre} instead of ${a.metre} m`);
    }
    for (const p of problems) fail(p);
    await page.close();
  }
} catch (e) { bad++; console.error(String(e.stack ?? e)); } finally { await browser.close(); await server.close(); }
console.log(bad ? `HAS ERRORS (${bad})` : 'GOOD');
process.exit(bad ? 1 : 0);
