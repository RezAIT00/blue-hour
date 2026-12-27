// The pictures of the loading page. A soft one of 96 x 54 dots stands in index.html, about 1 KB. The street itself comes a moment later, wide and
// upright: public/core/street.webp and street-tall.webp. The game takes over from it, so it must be the very same view: the start line as it is.
//   node src/core/tools/first-look.mjs --as O1      takes its own turn, 15 seconds. Again whenever the start line looks different
// It also saves what a player sees while the game loads (out/O1/first-look/), wide and upright, and the game itself beside it.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2)), root = findRoot(import.meta.dirname), out = path.join(root, 'out/O1/first-look'), file = path.join(root, 'index.html');
await takeTurn();
fs.mkdirSync(out, { recursive: true });
const view = await openView(root, args.as, 'firstlook'), { server, url } = await serve(root, view.dir), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', args.as ?? 'main') });
let code = 0;
try {
  const problems = [], shown = {};
  for (const [name, width, height, quality] of [['street', 1920, 1080, 66], ['street-tall', 780, 1688, 60]]) {
    const { page, problems: found } = await openGame(browser, url, { width, height, query: new URLSearchParams({ harness: '', q: 'high', seed: '1' }) });
    const png = Buffer.from(await page.evaluate(async () => {
      const h = window.__bluehour;
      h.bot(false);
      await h.wait(1); // she stands at the start line and waits for the button
      await h.step(24);
      return Array.from(new Uint8Array(await (await h.capture('image/png', 1)).arrayBuffer()));
    }));
    await page.close();
    problems.push(...found);
    shown[name] = png;
    fs.writeFileSync(path.join(out, `${name}.png`), png);
    const packed = await sharp(png).webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
    fs.mkdirSync(path.join(root, 'public/core'), { recursive: true });
    fs.writeFileSync(path.join(root, `public/core/${name}.webp`), packed);
    console.log(`${name}.webp ${(packed.length / 1024).toFixed(0)} KB`);
  }
  const small = await sharp(shown.street).resize(96, 54, { kernel: 'lanczos3' }).webp({ quality: 70, effort: 6 }).toBuffer();
  const html = fs.readFileSync(file, 'utf8'), next = html.replace(/(<div id="boot" style=")--look:[^"]*"/, `$1--look:url(data:image/webp;base64,${small.toString('base64')})"`);
  if (!next.includes(small.toString('base64'))) throw new Error('index.html has no <div id="boot" style="--look:...">');
  fs.writeFileSync(file, next);
  // The page alone, without its script: what stands there until the game comes.
  for (const [width, height] of [[1920, 1080], [390, 844], [844, 390]]) {
    const still = await browser.newPage({ viewport: { width, height } });
    await still.setContent(next.replace(/<script type="module"[^>]*><\/script>/, ''));
    const picture = `data:image/webp;base64,${fs.readFileSync(path.join(root, `public/core/${height > width ? 'street-tall' : 'street'}.webp`)).toString('base64')}`;
    await still.evaluate((picture) => {
      const street = document.querySelector('#boot .street');
      street.style.backgroundImage = `url(${picture})`;
      street.classList.add('there');
      document.getElementById('boot').style.setProperty('--soft', '.4');
      document.querySelector('[data-bar]').style.width = '60%';
      document.querySelector('[data-status]').textContent = 'Preparing 80 of 160';
    }, picture);
    await still.waitForTimeout(900);
    await still.screenshot({ path: path.join(out, `page-${width}x${height}.png`) });
    await still.close();
  }
  console.log(`${small.length} bytes in index.html (${(next.length / 1024).toFixed(1)} KB). Pictures in ${path.relative(root, out)}`);
  if (problems.length) { console.log(problems.join('\n')); code = 1; }
} catch (e) { console.error(String(e.stack ?? e)); code = 1; }
await browser.close();
await server.close();
process.exit(code);
