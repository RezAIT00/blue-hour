// Muted 60 s run on the real street. Give the first two flights to the
// keyboard for a controlled landing and run, then give it to the pilot.
import { launch, openGame, serve } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
import { takeTurn } from '../../src/core/tools/turn.mjs';
import { arm, save } from './capture.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const value = flag => process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag)+1] : undefined;
const script = value('--inputs'), replay = script && readFileSync(script, 'utf8').trim();
const seed = Number(value('--seed') ?? (replay ? 1 : 135));
await takeTurn();
const root = process.cwd(), view = await openView(root, 'S1', 'audio');
const { server, url } = await serve(root, view.dir, { port: 5306 });
const browser = await launch();
try {
  const { page, problems, info } = await openGame(browser, url, { width: 512, height: 288, query: 'harness&q=low&seed=' + seed });
  assert.equal(info.modules.audio.standIn, false);
  const bot = process.argv.includes('--bot'), crash = process.argv.includes('--crash');
  const path = replay ? 'out/S1/G1b/trial' : crash ? 'out/S1/G1/crash' : bot ? 'out/S1/G1/pilot' : 'out/S1/G1/take';
  await page.evaluate(async ({ bot, seed, replay }) => {
    const h = window.__bluehour;
    h.bot(bot);
    await h.load({ seed, inputs: replay });
    h.perf(true);
  }, { bot, seed, replay });
  await arm(page);
  await page.evaluate(async ({ bot, crash, film }) => {
    const h = window.__bluehour, start = performance.now();
    if (film) { await h.step(1200); return; }
    if (!bot) {
      for (const [burn, count] of [[true, 50], [false, 34], [true, 19], [false, 141], [true, 18], [false, 68]]) {
        window.dispatchEvent(new KeyboardEvent(burn ? 'keydown' : 'keyup', { code: 'Space' }));
        await h.step(count);
      }
      if (crash) {
        await h.step(97);
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
        await h.step(17);
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
        await h.step(216);
        return;
      }
      h.bot(true);
    }
    for (let i = bot ? 0 : 330; i < 3600; i += 30) {
      if (performance.now() - start > 110000) throw Error('GPU turn limit');
      await h.step(30);
    }
  }, { bot, crash, film: !!replay });
  const frames = await save(page, path + '.json');
  const { events, frames: track } = JSON.parse(readFileSync(path + '.json', 'utf8'));
  const diag = await page.evaluate(async () => {
    const h = window.__bluehour;
    return { info: await h.info(), stats: h.stats(), cpu: h.perf().modulesMs.audio };
  });
  const summary = {
    head: view.head, seed, replay, frames, events: events.map(e => [e.type, +e.time.toFixed(3)]),
    open: track.filter(s => s.open > .8).length, skimming: track.filter(s => s.wash > .4).length,
    running: track.filter(s => s.running).length, problems, ...diag,
  };
  writeFileSync(path + '.info.json', JSON.stringify(summary, null, 2));
  console.log({ ...summary, info: summary.info.modules.audio, events: summary.events.slice(0, 30) });
  assert.equal(frames, replay ? 1200 : crash ? 660 : 3600);
  assert.equal(problems.length, 0);
  assert.equal(summary.info.faults.length, 0);
  if (replay) {
    assert(track.at(-1).flying);
    console.log('Water, shop frames', track.filter(s=>s.water>.3 && s.wash>.2).length,
      track.filter(s=>s.shopL || s.shopR).length);
  } else if (crash) {
    assert(events.some(e => e.type === 'hit') && events.some(e => e.type === 'runOver'));
  } else {
    if (!bot) assert(summary.open && summary.skimming && summary.running);
    assert(track.at(-1).flying && track.at(-1).distance > 520);
  }
} finally {
  await browser.close();
  await server.close();
}
