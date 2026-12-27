// Does a walker stand on the ground from afar? The critic's five pictures of the shower in Broome (reel.mjs, night-broome, f619 to f649), drawn picture by picture as he does, and the match shot `wet`.
// Through the queue: node art/people/far.mjs --out out/O4/far [--set "before:kept;a:0.9,0.2"] (half as long, half as wide: FAR of out/O4/work/offer-far.patch, which is not on main; `kept` shows what the folder has). A sheet of cuts for each setting. O4.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
const root = path.resolve(import.meta.dirname, '../..'), lib = (n) => import(pathToFileURL(path.join(root, 'tools/lib', n)).href);
const { parseArgs } = await lib('args.mjs'), { launch, openGame, serve, write } = await lib('browser.mjs'), { openView } = await lib('view.mjs');
const a = parseArgs(process.argv.slice(2), []), out = path.resolve(root, a.out ?? 'out/O4/far'), sets = String(a.set ?? 'now').split(';').map((s) => { const [name, v] = s.split(':'); return { name, kept: v === 'kept', v: v && v !== 'kept' ? v.split(',').map(Number) : null }; });
const CUTS = { 619: [110, 578], 628: [99, 569], 634: [97, 570], 642: [87, 574], 649: [76, 582] };
const view = await openView(root, a.as ?? 'O4', 'shoot'), { server, url } = await serve(root, view.dir, { onSave: (n, b) => write(path.join(out, n), b) }), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', 'O4s') });
try {
  const { page, problems } = await openGame(browser, url, { width: 1920, height: 1080, query: new URLSearchParams({ harness: '', q: a.q ?? 'high', seed: '1' }) });
  await page.waitForFunction(() => { let there = false; window.__bluehour.engine.scene.traverse((o) => { if (o.name === 'people' && o.isSkinnedMesh) there = true; }); return there; }, null, { timeout: 60000 });
  const all = JSON.parse(fs.readFileSync(path.join(root, 'tools/critic/match.json'), 'utf8')), wet = (all.shots ?? all).find((q) => q.name === 'wet');
  for (const set of sets.filter((q) => !q.kept)) console.log(await page.evaluate(async ({ set, wet, frames }) => {
    const h = window.__bluehour, e = h.engine, said = [], { links } = await import('/src/materials/links.ts'), { FAR } = await import('/src/people/index.ts'), spots = links.ambient.contacts.all;
    if (set.v && FAR) [FAR.long, FAR.wide] = set.v;
    const save = async (n, dt) => fetch(`/__save/${set.name}/${n}.png`, { method: 'POST', body: await h.capture('image/png', undefined, dt) });
    // Which of the 24 places in the table the soles have, how far off they are and how big their dark is.
    const tell = () => spots.map((c, i) => ({ c, i })).filter(({ c }) => c.people || Math.abs(c.halfWidth / c.halfLength - 0.5) < 0.2 && c.strength > 0.01 && c.away < 60 && Math.abs(c.at.x) > 4.5).map(({ c, i }) => `#${i} ${c.away.toFixed(1)} m x ${c.at.x.toFixed(1)} s ${c.strength.toFixed(2)} ${c.halfWidth.toFixed(3)}/${c.halfLength.toFixed(3)}`).join(', ');
    h.bot(true); h.botSkill(1); await h.load({ seed: 1, forced: { night: 1, rain: 1, block: 'broomeSpring' } }); await h.step(90);
    for (let i = 540; i <= 649; i++) { await e.chunks.settled(); if (frames.includes(i)) { await save(`f${i}`, 1 / 60); said.push(`f${i} at ${e.ctx.courier.distance.toFixed(1)}, eye ${e.ctx.camera.position.y.toFixed(2)}: ${tell()}`); } else e.frame(1 / 60); }
    h.addShots([wet]); await h.shot('wet'); await save('wet', 0); said.push(`wet, eye ${e.ctx.camera.position.y.toFixed(2)}, focal ${(e.ctx.camera.projectionMatrix.elements[5] * 540).toFixed(0)}: ${tell()}`);
    if (set.name === 'a') said.push(`all at the end: ${spots.map((c, i) => `#${i} ${c.away.toFixed(1)} m ${c.halfWidth.toFixed(2)}/${c.halfLength.toFixed(2)} s ${c.strength.toFixed(2)} ${c.source.name || c.source.parent?.name || '?'}`).slice(0, 34).join(', ')}`);
    return `${set.name}\n  ${said.join('\n  ')}`;
  }, { set, wet, frames: Object.keys(CUTS).map(Number) }).catch((e) => `${set.name} failed ${e.message.slice(0, 400)}`));
  if (problems.length) console.log(problems.slice(0, 5).join('\n'));
} finally { await browser.close(); await server.close(); }
// The critic's cuts under one another, three times as large.
const W = 250, H = 190, z = 1.6, rows = [];
for (const [r, { name }] of sets.entries()) for (const [k, [f, [x, y]]] of Object.entries(CUTS).entries()) { const file = path.join(out, name, `f${f}.png`); if (fs.existsSync(file)) rows.push({ input: await sharp(file).extract({ left: x, top: y, width: W, height: H }).resize(W * z, H * z, { kernel: 'nearest' }).png().toBuffer(), left: k * (W * z + 4), top: r * (H * z + 4) }); }
await sharp({ create: { width: 5 * (W * z + 4), height: sets.length * (H * z + 4), channels: 3, background: '#111' } }).composite(rows).png().toFile(path.join(out, 'steps.png'));
process.exit(0);
