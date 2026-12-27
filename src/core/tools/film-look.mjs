// Moments of a run through the game's own lens, as stills and one sheet. Before a film: is everything in the picture as it should be?
//   node src/core/tools/film-look.mjs [--as O1] [--inputs src/game/tools/film-g1.txt] [--at 1.5,5.9,6.4,7.4,10.3,14,17,19.2] [--seed 1] [--q high]
//   --stops 24 [--until 120]     instead of a film: that many moments anywhere in a run of the bot, always the same for one seed (CONTRACT 8, Up close)
// Takes its own turn, about 40 s. Without --as: main alone, as the film will show it. Pictures in out/O1/film-look/
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { list, parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2)), root = findRoot(import.meta.dirname), out = path.join(root, args.out ?? 'out/O1/film-look');
const stops = Number(args.stops ?? 0), dice = ((x) => () => (x = (x * 48271) % 2147483647) / 2147483647)(Number(args.seed ?? 1) * 7919 + 1);
const inputs = stops ? undefined : fs.readFileSync(path.join(root, args.inputs ?? 'src/game/tools/film-g1.txt'), 'utf8').trim(), times = (stops ? Array.from({ length: stops }, () => Math.round((2 + dice() * (Number(args.until ?? 120) - 2)) * 60) / 60) : list(args.at ?? '1.5,5.9,6.4,7.4,10.3,14,17,19.2').map(Number)).sort((a, b) => a - b);
await takeTurn();
fs.mkdirSync(out, { recursive: true });
const view = await openView(root, args.as, 'filmlook'), { server, url } = await serve(root, view.dir), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', args.as ?? 'main') });
let code = 0;
try {
  const { page, problems } = await openGame(browser, url, { width: 1920, height: 1080, query: new URLSearchParams({ harness: '', q: args.q ?? 'high', seed: args.seed ?? '1' }) });
  console.log(`main ${view.head.slice(0, 7)}${args.as ? ` with the files of ${args.as}` : ''}`);
  await page.evaluate(([seed, inputs]) => { window.__bluehour.bot(inputs === null); return window.__bluehour.load({ seed, inputs: inputs ?? undefined }); }, [Number(args.seed ?? 1), inputs ?? null]);
  const tiles = [];
  let now = 0;
  for (const t of times) {
    const jpg = Buffer.from(await page.evaluate(async ([wait]) => {
      const h = window.__bluehour, near = Math.min(wait, 0.5);
      if (wait > near) await h.skip(wait - near); // the last half second picture by picture, for what the lens and the wake remember
      await h.step(Math.max(1, Math.round(near * 60)));
      return Array.from(new Uint8Array(await (await h.capture('image/jpeg', 0.95)).arrayBuffer()));
    }, [t - now]));
    now = t;
    const file = path.join(out, `${t.toFixed(2)}.jpg`);
    fs.writeFileSync(file, jpg);
    tiles.push(await sharp(jpg).resize(960, 540).toBuffer());
    const run = await page.evaluate(() => { const { courier, run } = window.__bluehour.engine.ctx; return `${run.phase}, ${courier.distance.toFixed(0)} m, night ${run.night?.toFixed(2)}, rain ${run.rain?.toFixed(2)}`; });
    console.log(`${t.toFixed(2)} s  ${run}`);
    if (/^(over|ended|dead)/.test(run)) break;
  }
  const rows = Math.ceil(tiles.length / 2);
  await sharp({ create: { width: 1920, height: rows * 540, channels: 3, background: '#000' } }).composite(tiles.map((input, i) => ({ input, left: (i % 2) * 960, top: Math.floor(i / 2) * 540 }))).jpeg({ quality: 88 }).toFile(path.join(out, 'sheet.jpg'));
  if (problems.length) { console.log(problems.slice(0, 10).join('\n')); code = 1; }
} catch (e) { console.error(String(e.stack ?? e)); code = 1; }
await browser.close();
await server.close();
process.exit(code);
