// The same places under other weights of the sky and of the lamps, without a new bake: node art/light/tints.mjs --as O2 --out out/O2/tints --shots north,row --shots-file x.json --sets '{"a":{},"b":{"tint":[0.92,1.06,1]}}' [--time 0]   (through the queue). A set may also hold `wet` and `shower` (src/materials/ground.ts) and `js`, run before the picture with `m`, the path of a module (each set must then set the same things)
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../tools/lib/args.mjs';
import { launch, openGame, serve, write } from '../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../tools/lib/view.mjs';
const a = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname), out = path.resolve(root, a.out ?? 'out/O2/tints'), sets = JSON.parse(a.sets ?? '{"now":{}}');
const view = await openView(root, a.as ?? 'O2', 'shoot'), { server, url } = await serve(root, view.dir, { onSave: (n, b) => write(path.join(out, n), b) }), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', 'O2') });
setTimeout(() => process.exit(1), 260000).unref();
let code = 1;
try {
  const { page } = await openGame(browser, url, { width: 1920, height: 1080, query: new URLSearchParams({ harness: '', q: a.q ?? 'high', seed: '1', ...(a.light ? { light: a.light } : {}) }) });
  if (a['shots-file']) await page.evaluate((s) => window.__bluehour.addShots(s), JSON.parse(fs.readFileSync(a['shots-file'], 'utf8')));
  for (const shot of a.shots.split(',')) for (const [name, set] of Object.entries(sets)) await page.evaluate(async ({ shot, name, set, time }) => {
    const h = window.__bluehour, { TIMES } = await import('/src/render/sky.ts'), { WET, SHOWER, STONES, UNEVEN, JOINTS, SEEN } = await import('/src/materials/ground.ts'), { MORNING, DEEP } = await import('/src/render/sky.ts'), { VEIL } = await import('/src/materials/clear.ts'), { RIM } = await import('/src/render/ambient.ts'), { js, wet, shower, stones, uneven, joints, morning, deep, veil, posts, wait, rim, seen, ...rest } = set, flat = UNEVEN.value, laid = STONES.value.clone(), was = { ...TIMES[time] }, stone = WET.value.clone(), joint = JOINTS.value.clone(), rain = SHOWER.value.clone(), high = DEEP.value.clone(), film = VEIL.value, gain = h.engine.modules.light.lab.field.posts.gain, lit = gain.value, edge = RIM.value.clone();
    if (rim) RIM.value.set(...rim);
    if (posts !== undefined) gain.value = posts;
    if (deep) DEEP.value.set(...deep).multiplyScalar(5e-4);
    if (veil !== undefined) VEIL.value = veil;
    if (wet) TIMES[time].wet = wet;
    if (morning) Object.assign(MORNING.value, { x: morning[0], y: morning[1], z: morning[2] });
    if (stones) STONES.value.set(...stones);
    if (joints) JOINTS.value.set(...joints);
    if (uneven !== undefined) UNEVEN.value = uneven;
    SEEN.value = seen ?? 0.75;
    if (shower) SHOWER.value.set(...shower);
    Object.assign(TIMES[time], rest);
    if (js) await (new Function('m', `return (async () => { ${js} })()`))((p) => import(p));
    await h.shot(shot);
    if (wait) await h.step(wait);
    await fetch(`/__save/${shot}-${name}.jpg`, { method: 'POST', body: await h.capture('image/jpeg', 0.93, 0) });
    Object.assign(TIMES[time], was); WET.value.copy(stone); SHOWER.value.copy(rain); STONES.value.copy(laid); UNEVEN.value = flat; JOINTS.value.copy(joint); DEEP.value.copy(high); VEIL.value = film; gain.value = lit; RIM.value.copy(edge);
  }, { shot, name, set, time: Number(a.time ?? 0) });
  code = 0; console.log('done');
} catch (e) { console.error(e.message.slice(0, 400)); } finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
  await server.close?.();
  process.exit(code);
}
