// Is any shader built while she runs? One new page for each seed: a page that has already played another road has built what that road shows.
//   node src/core/tools/late.mjs --as O1 --q high [--seeds 1,17,24] [--slow]    about a minute for three seeds, through the queue
// --all plays every helper, hazard, machine, jacket and time of the night there is, a few seconds each, one after the other in one page.
// --slow holds back everything that is not part of the first download until she has run 60 m, as on a slow line. What arrives later may have
// its shaders built beside the game, but not in the middle of a picture. --except a,b lets files pass.
import fs from 'node:fs';
import path from 'node:path';
import { list, parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, reportInfo, serve, verdict } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2), ['slow', 'all']), q = args.q ?? 'high', root = findRoot(import.meta.dirname);
await takeTurn();
const view = await openView(root, args.as, 'late'), { server, url } = await serve(root, view.dir), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', args.as ?? 'main') });
const first = new Set(JSON.parse(fs.readFileSync(path.join(view.dir, 'src/core/first.json'), 'utf8')));
/** Milliseconds a part may hold up the page for one new piece while she flies. Generous: other jobs run beside this one. */
const HOLD = 10;
let code = 0;
// Whatever hangs, the queue goes on.
setTimeout(() => { console.log('FAIL  stopped after ten minutes'); process.exit(1); }, 600000).unref();
console.log(`main ${view.head.slice(0, 7)}${args.as ? ` with the files of ${args.as}` : ''}, ${q}${args.slow ? ', a slow line' : ''}`);
try {
  for (const seed of list(args.seeds ?? '1,17,24')) {
    let letGo;
    const held = new Set();
    const gone = new Promise((r) => { letGo = r; });
    const pages = { newPage: async (o) => {
      const page = await browser.newPage(o);
      await page.exposeFunction('letGo', () => { letGo(); return args.slow === true; });
      if (args.slow) await page.route(/\.(ktx2|glb|json|wav|bin)(\?|$)/, async (route) => {
        const name = new URL(route.request().url()).pathname.slice(1);
        if (!first.has(name) && !list(args.except).includes(name) && !/^(src|node_modules|@|tests|tools)/.test(name)) { held.add(name); await gone; }
        await route.continue().catch(() => {});
      });
      return page;
    } };
    // Only what the player does not wait for may be held back. If the start hangs, one of these is the reason.
    const hangs = setTimeout(() => console.log(`FAIL  the game does not start on a slow line, seed ${seed}. Held back: ${[...held].join(', ') || 'nothing'}`), 60000);
    const { page, info, problems } = await openGame(pages, url, { width: 640, height: 360, query: new URLSearchParams({ harness: '', q, seed }) });
    clearTimeout(hangs);
    if (seed === list(args.seeds ?? '1,17,24')[0]) reportInfo(info);
    const met = await page.evaluate(async ([seconds, slow]) => {
      const h = window.__bluehour, e = h.engine;
      h.bot(true);
      // `load` waits for the best version of everything, and that is what a slow line does not have yet.
      await (slow ? e.startRun(e.seed) : h.load({ seed: e.seed }));
      h.perf(true);
      // From here on nobody may hold up the page to make something for a new piece of road for the first time (S5, 05:39: 25 to 40 ms at 153 m, every run).
      const { standstill } = e.chunks;
      for (const part of Object.keys(standstill)) delete standstill[part];
      h.play(); // on the display clock, as a player has it
      const until = performance.now() + seconds * 1000;
      let runs = 1, held = slow;
      while (performance.now() < until) {
        await new Promise(requestAnimationFrame);
        if (held && e.ctx.courier.distance > 60) { held = false; void window.letGo(); }
        if (e.ctx.run.phase === 'over' && !e.starting) { runs++; await h.restart(); }
      }
      const p = h.perf();
      return { standstill: { ...standstill }, late: p.latePipelines, runs, uploads: p.uploads, metres: Math.round(e.ctx.courier.distance) };
    }, [Number(args.seconds ?? 25), args.slow === true]);
    // On a slow line things arrive while she flies: their shaders are built beside the game, and forty files at once may weigh more in one picture.
    if (args.slow) { met.late = met.late.filter((l) => !l.endsWith('beside the game')); if (met.uploads.maxMB < 2.5) met.uploads.overLimit = []; }
    console.log(`${met.late.length ? 'FAIL' : 'pass'}  seed ${seed}: ${met.late.length} shaders built in play, ${met.runs} runs, most to the card in one picture ${met.uploads.maxMB.toFixed(2)} MB${args.slow ? `, ${held.size} files held back` : ''}${met.late.map((x) => `\n      ${x}`).join('')}${met.uploads.overLimit.map((x) => `\n      OVER 1 MB: ${x}`).join('')}`);
    const slow = Object.entries(met.standstill).sort((a, b) => b[1].worst - a[1].worst), over = slow.filter(([, t]) => t.worst > HOLD);
    if (over.length) code = 1;
    console.log(`${over.length ? 'FAIL' : 'pass'}  seed ${seed}: longest standstill for a new piece in ${met.metres} m: ${slow.slice(0, 4).map(([part, t]) => `${part} ${t.worst.toFixed(1)} ms (${t.at})`).join(', ') || 'none was made'}`);
    // A run of a minute meets few of the things there are. Two shaders of a helper came late like that in every run of S5 for G1, and not here.
    if (args.all && seed === list(args.seeds ?? '1,17,24')[0]) {
      const each = await page.evaluate(async (seconds) => {
        const h = window.__bluehour, e = h.engine, out = [];
        const all = [
          ...[...e.ctx.hazards.keys()].map((hazard) => ({ hazard })), ...['longExposure', 'secondSkin', 'coil'].map((helper) => ({ helper })),
          ...[1, 2].flatMap((turbine) => [0, 1].map((finish) => ({ turbine, finish, jacket: finish }))), { finish: 1, jacket: 1 },
          ...[1, 2].flatMap((night) => [0, 1].map((rain) => ({ night, rain }))), { night: 1, rain: 1, helper: 'longExposure' }, { night: 2, helper: 'coil' }, { block: 'broomeSpring' },
        ];
        for (const forced of all) {
          const from = e.latePipelines.length, name = Object.entries(forced).map((x) => x.join(' ')).join(', ');
          await h.load({ seed: e.seed, forced });
          h.play();
          for (const until = performance.now() + seconds * 1000; performance.now() < until;) await new Promise(requestAnimationFrame);
          out.push([name, Math.round(e.ctx.courier.distance), e.ctx.run.phase, e.latePipelines.slice(from)]);
        }
        return out;
      }, Number(args.each ?? 3));
      const bad = each.filter(([, , , late]) => late.length);
      if (bad.length) code = 1;
      console.log(`${bad.length ? 'FAIL' : 'pass'}  ${each.length} things forced, ${bad.length} of them build a shader in play\n${each.map(([name, metres, phase, late]) => `      ${late.length ? 'FAIL' : 'ok  '}  ${name.padEnd(34)} ${metres} m, ${phase}${late.map((l) => `\n              ${l}`).join('')}`).join('\n')}`);
    }
    const behind = (await page.evaluate(() => [...window.__bluehour.engine.downloads.files.values()].filter((f) => f.group === 'first').map((f) => f.url))).filter((u) => !first.has(u));
    if (behind.length) { console.log(`FAIL  the start waits for files that src/core/first.json does not list: ${behind.join(', ')}`); code = 1; }
    const result = verdict(await page.evaluate(() => window.__bluehour.info()), problems, 'webgpu');
    if (result || met.late.length || met.uploads.overLimit.length) code ||= result || 1;
    letGo();
    await page.close();
  }
} catch (e) { console.error(String(e.message ?? e)); code = 1; }
await browser.close();
await server.close();
console.log(code === 0 ? 'GOOD' : code === 3 ? 'NOT VALID' : 'HAS ERRORS');
process.exit(code);
