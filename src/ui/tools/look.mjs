// Pictures of every screen, at the size of a desk, a phone held flat and a phone held up. Through the queue:
//   $Q node src/ui/tools/look.mjs [--out out/O5/g1/screens] [--sizes 1920x1080,844x390,390x844]
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve, verdict } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { complaints, legible } from './legible.mjs';

const args = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname), out = path.resolve(root, args.out ?? 'out/O5/g1/screens'), began = Date.now();
fs.mkdirSync(out, { recursive: true });
const view = await openView(root, args.as ?? 'O5', 'shoot'), { server, url } = await serve(root, view.dir, {}), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders/O5') });
// She stands for a second, then flies the line of the film. `into the lorry` goes on without a button.
const film = fs.readFileSync(path.join(root, 'src/game/tools/film-g1.txt'), 'utf8').trim(), stand = '60:,1:C,';
const forced = args.night === undefined ? undefined : { night: Number(args.night), rain: Number(args.rain ?? 0) };
let code = 1, saved = '', walked = false, unread = 0;
try {
  const { page, problems } = await openGame(browser, url, { width: 1280, height: 720, query: new URLSearchParams({ harness: '', q: args.q ?? 'high', seed: '1' }) });
  await page.evaluate(() => { localStorage.setItem('bluehour.kept', JSON.stringify({ metres: 912, checks: 342, done: ['two-windows'] })); });
  await page.reload();
  await page.waitForFunction(() => '__bluehourReady' in window);
  await page.evaluate(() => window.__bluehourReady);
  // Every picture is also measured: letters of 16 px and 4.5 to 1 at least, buttons 44 px high, nothing outside or on one another.
  const shot = async (name) => {
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(out, `${name}.png`) });
    const seen = await legible(page), bad = complaints(name, seen), least = Math.min(...seen.texts.map((t) => t.ratio));
    console.log(`${name}: ${seen.texts.length} lines, least ${least.toFixed(1)} to 1, smallest ${Math.min(...seen.texts.map((t) => t.size)).toFixed(1)} px; ${seen.things.length} buttons, lowest ${Math.min(...seen.things.map((t) => t.height)).toFixed(0)} px`);
    for (const b of bad) console.log(`  ${b}`);
    unread += bad.length;
  };
  const to = (inputs, seconds) => page.evaluate(async ([i, s, forced]) => { const h = window.__bluehour; h.bot(false); await h.load({ seed: 1, inputs: i, forced }); if (s > 0.5) await h.skip(s - 0.4); await h.step(24); }, [inputs, seconds, forced]);
  for (const size of String(args.sizes ?? '1920x1080,844x390,390x844').split(',')) {
    const [width, height] = size.split('x').map(Number);
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    await to('9000:,1:C,', 0.45); await shot(`${size}-title`);
    // The workshop with enough for one machine: as she is, the second one tried on, the jobs.
    const tap = async (text) => { await page.locator('#ui section.on').getByRole('button', { name: text }).first().click(); await page.evaluate(() => window.__bluehour.step(3)); };
    // The machines come over the line when they are first tried on, the lens needs a second to come near.
    const settle = async () => { for (let i = 0; i < 12; i++) { await page.evaluate(() => window.__bluehour.step(8)); await page.waitForTimeout(80); } };
    await tap('Settings'); await shot(`${size}-settings`); await tap('Forget everything'); await shot(`${size}-forget`); await tap('Back');
    if (args.part === 'settings') continue;
    await tap('Workshop'); await settle(); await shot(`${size}-workshop`);
    await tap('Foundry Twin'); await settle(); await shot(`${size}-workshop-try`);
    await tap('Paper Kite'); await settle(); await shot(`${size}-workshop-kite`);
    await tap('Ochre'); await settle(); await shot(`${size}-workshop-ochre`);
    await tap('Jobs'); await shot(`${size}-jobs`);
    await tap('Back');
    await to(stand + film, 2.35); await shot(`${size}-rise`);
    await to(stand + film, 9.2); await shot(`${size}-address`);
    await to(stand + film, 11.1); await shot(`${size}-delivered`);
    // A film knows no pause and would fly on behind the sheet: from here on the buttons count.
    await page.evaluate(() => { window.__bluehour.engine.replay = null; });
    await page.click('#ui .halt'); await page.evaluate(() => window.__bluehour.step(3)); await shot(`${size}-pause`);
    const metre = () => page.evaluate(() => window.__bluehour.engine.ctx.courier.distance), stood = await metre();
    // Photo mode as it begins, then from the front and near, with the glass wide open.
    await tap('Take a picture'); await shot(`${size}-photo`);
    await page.mouse.move(width * 0.5, height * 0.3); await page.mouse.down(); await page.mouse.move(width * 0.5 + height * 0.95, height * 0.36, { steps: 6 }); await page.mouse.up();
    await page.mouse.wheel(0, -400); await page.mouse.wheel(0, -300);
    for (let i = 0; i < 6; i++) { await page.evaluate(() => window.__bluehour.step(3)); await page.waitForTimeout(60); }
    await shot(`${size}-photo-front`);
    // Two thirds of a stop brighter, and long enough for the glass to be laid together.
    await page.getByLabel('Light').fill('0.665');
    for (let i = 0; i < 14; i++) { await page.evaluate(() => window.__bluehour.step(6)); await page.waitForTimeout(60); }
    await shot(`${size}-photo-light`);
    if (await metre() !== stood) throw new Error(`she flew on behind the pause: ${stood} then ${await metre()}`);
    // What the player gets, as the browser hands it over.
    if (!saved) {
      const [file] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.locator('#ui .photo .go').click(), (async () => { for (let i = 0; i < 90 && !saved; i++) { await page.evaluate(() => window.__bluehour.step(1)); await page.waitForTimeout(8); } })()]);
      saved = file.suggestedFilename();
      await file.saveAs(path.join(out, saved));
      console.log(`saved ${saved}, ${Math.round(fs.statSync(path.join(out, saved)).size / 1024)} KB`);
    }
    await tap('Back');
    await page.click('#ui .pause nav button'); await page.evaluate(() => window.__bluehour.step(3)); await shot(`${size}-go-on`);
    await to(`${stand}170:,60:B,1600:`, 14); await shot(`${size}-over`);
    if (walked) continue;
    // From the end of a run to the bench and off again. Without recorded presses: those would answer in place of the buttons.
    walked = true;
    await page.evaluate(async () => { const h = window.__bluehour; await h.load({ seed: 1 }); await h.skip(13); await h.step(30); });
    const state = () => page.evaluate(() => ({ phase: window.__bluehour.engine.ctx.run.phase, on: document.querySelector('#ui section.on')?.className ?? '' }));
    const until = async (what, good) => { for (let i = 0; i < 60; i++) { const s = await state(); if (good(s)) { console.log(`${what}: ${JSON.stringify(s)}`); return; } await page.evaluate(() => window.__bluehour.step(1)); await page.waitForTimeout(50); } throw new Error(`${what} did not come: ${JSON.stringify(await state())}`); };
    await page.locator('#ui section.on').getByRole('button', { name: 'Workshop' }).click();
    await until('at the bench', (s) => s.phase === 'ready' && s.on.includes('shop'));
    await page.keyboard.press('Escape');
    await until('Escape leaves it', (s) => s.on.includes('title'));
    await tap('Workshop');
    await page.locator('#ui section.on').getByRole('button', { name: 'Fly' }).click();
    await until('off she goes', (s) => s.phase === 'flying' && s.on.includes('play'));
    await page.click('#ui .halt');
    await until('paused', (s) => s.on.includes('pause'));
    // The sliders with keys: two steps down and one up are kept, and the slider keeps the keys.
    await page.getByLabel('Sound').focus();
    for (const key of ['ArrowLeft', 'ArrowDown', 'ArrowUp']) await page.keyboard.press(key);
    const kept = await page.evaluate(() => [JSON.parse(localStorage.getItem('bluehour.settings') ?? '{}').all, document.activeElement?.tagName]);
    if (Math.abs(kept[0] - 0.95) > 1e-6 || kept[1] !== 'INPUT') throw new Error(`sound with keys: ${kept}`);
    console.log(`sound with keys: ${kept}`);
    await page.keyboard.press('ArrowRight');
    await page.locator('#ui section.on').getByRole('button', { name: 'Go on' }).click();
    await until('stands and waits', (s) => s.on.includes('play'));
    const before = await page.evaluate(async () => { const c = window.__bluehour.engine.ctx.courier; await window.__bluehour.step(30); return [c.distance, c.burning]; });
    await page.keyboard.down('Space');
    const after = await page.evaluate(async () => { const c = window.__bluehour.engine.ctx.courier, was = c.distance; await window.__bluehour.step(30); return [was, c.distance, c.burning]; });
    await page.keyboard.up('Space');
    if (before[0] !== after[0] || after[1] <= after[0] || !after[2]) throw new Error(`going on: ${before} then ${after}`);
    console.log(`waited at ${before[0].toFixed(1)} m, went on burning to ${after[1].toFixed(1)} m`);
  }
  const { faults } = await page.evaluate(() => window.__bluehour.info());
  console.log(`${unread} complaints`);
  code = verdict({ software: false, backend: 'webgpu', faults }, problems, 'webgpu') || (unread ? 1 : 0);
} catch (e) { console.error(String(e.stack ?? e)); } finally { await browser.close(); await server.close(); }
console.log(`${code === 0 ? 'GOOD' : unread ? 'NOT ALL CAN BE READ' : 'HAS ERRORS'}  ${out}  ${((Date.now() - began) / 1000).toFixed(1)} s`);
process.exit(code);
