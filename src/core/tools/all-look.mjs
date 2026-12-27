// The whole game on one sheet: every hazard 11 m before she meets it, every helper, every machine, every time of the night, dry and wet.
//   node src/core/tools/all-look.mjs [--as O1] [--q high] [--only hazards,nights,helpers] [--seed 1] [--out out/O1/all]     takes its own turn, about a minute
// Without --as: main alone. Pictures at full size and sheet.jpg in --out.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { list, parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2)), root = findRoot(import.meta.dirname), out = path.join(root, args.out ?? 'out/O1/all'), seed = Number(args.seed ?? 1), only = args.only ? list(args.only) : ['hazards', 'nights', 'helpers'];
await takeTurn();
fs.mkdirSync(out, { recursive: true });
const view = await openView(root, args.as, 'alllook'), { server, url } = await serve(root, view.dir), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', args.as ?? 'main') });
let code = 0;
try {
  const { page, problems } = await openGame(browser, url, { width: 1920, height: 1080, query: new URLSearchParams({ harness: '', q: args.q ?? 'high', seed }) });
  console.log(`main ${view.head.slice(0, 7)}${args.as ? ` with the files of ${args.as}` : ''}, ${args.q ?? 'high'}`);
  const things = await page.evaluate(() => { const e = window.__bluehour.engine; return { hazards: [...e.ctx.hazards.keys()] }; });
  const wanted = [
    ...(only.includes('hazards') ? things.hazards.map((hazard) => ({ hazard })) : []),
    ...(only.includes('nights') ? [{ night: 0, rain: 0 }, { night: 1, rain: 0 }, { night: 1, rain: 1 }, { night: 2, rain: 0 }] : []),
    ...(only.includes('helpers') ? [{ helper: 'longExposure', night: 1 }, { helper: 'secondSkin' }, { helper: 'coil' }, { turbine: 1 }, { turbine: 2, jacket: 1 }] : []),
  ];
  const tiles = [];
  for (const forced of wanted) {
    const name = Object.entries(forced).map((x) => x.join('-')).join('_');
    const { jpg, told } = await page.evaluate(async ([forced, seed]) => {
      const h = window.__bluehour, e = h.engine;
      h.bot(true);
      await h.load({ seed, forced });
      await h.skip(1);
      const next = () => Math.min(...e.ctx.pieces.flatMap((p) => p.hazards.filter((z) => z.kind === forced.hazard).map((z) => z.at - e.ctx.courier.distance)).filter((d) => d > 9));
      if (!forced.hazard) await h.skip(6);
      else for (let i = 0; i < 120; i++) { const left = next(); if (left < 13 || e.ctx.run.phase !== 'flying') break; await h.skip(left > 30 ? 0.8 : 0.1); }
      await h.step(12);
      const jpg = Array.from(new Uint8Array(await (await h.capture('image/jpeg', 0.95)).arrayBuffer()));
      return { jpg, told: `${e.ctx.run.phase}, ${e.ctx.courier.distance.toFixed(0)} m${forced.hazard ? `, ${next().toFixed(1)} m before it` : ''}` };
    }, [forced, seed]);
    fs.writeFileSync(path.join(out, `${name}.jpg`), Buffer.from(jpg));
    const label = Buffer.from(`<svg width="640" height="360"><rect width="640" height="24" fill="#000a"/><text x="8" y="17" font-family="sans-serif" font-size="14" fill="#fff">${name}  ${told}</text></svg>`);
    tiles.push(await sharp(Buffer.from(jpg)).resize(640, 360).composite([{ input: label }]).toBuffer());
    console.log(`${name.padEnd(30)} ${told}`);
  }
  const wide = 3, rows = Math.ceil(tiles.length / wide);
  await sharp({ create: { width: 640 * wide, height: rows * 360, channels: 3, background: '#000' } }).composite(tiles.map((input, i) => ({ input, left: (i % wide) * 640, top: Math.floor(i / wide) * 360 }))).jpeg({ quality: 88 }).toFile(path.join(out, 'sheet.jpg'));
  if (problems.length) { console.log(problems.slice(0, 10).join('\n')); code = 1; }
} catch (e) { console.error(String(e.stack ?? e)); code = 1; }
await browser.close();
await server.close();
process.exit(code);
