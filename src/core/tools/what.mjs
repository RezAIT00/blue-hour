// What is that thing in the picture, and whose is it? Pixels of a still at 1920 x 1080. See docs/HOWTO.md.
//   npm run what -- --as O5 --at "turn:1500,300;540,600 junction40:960,370"            (GPU: through the render queue)
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2), []);
if (!args.at) throw new Error('say where: --at "turn:1500,300;540,600"');
const wanted = String(args.at).trim().split(/\s+/).map((one) => {
  const [shot, points] = one.split(':');
  return { shot, points: (points ?? '').split(';').map((p) => p.split(',').map(Number)) };
});
for (const { shot, points } of wanted) if (points.some((p) => p.length !== 2 || p.some(Number.isNaN))) throw new Error(`cannot read the points of ${shot}`);
await takeTurn();
const root = findRoot(import.meta.dirname), view = await openView(root, args.as, 'shoot');
const { server, url } = await serve(root, view.dir), browser = await launch();
try {
  const { page } = await openGame(browser, url, { width: 960, height: 540, query: new URLSearchParams({ harness: '', q: args.q ?? 'high' }) });
  for (const { shot, points } of wanted) {
    const found = await page.evaluate(async ({ shot, points }) => {
      await window.__bluehour.shot(shot);
      return window.__bluehour.what(points.map(([x, y]) => [x / 1920, y / 1080]), 3);
    }, { shot, points });
    console.log(shot);
    points.forEach((p, i) => console.log(`  ${p.join(',')}: ${found[i].map((f) => `${f.module} "${f.object}" (${f.material}) ${f.metres} m away, ${f.along} m along the road, ${f.beside} beside, height ${f.at[1]}`).join('\n      behind it: ') || 'nothing a ray can meet: made by a shader (water, sparks, leaves) or sky'}`));
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(0);
