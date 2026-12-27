// Does a big model reach the card in strips below 1 MB a picture, and does it then look exactly like one uploaded in one go?
//   node src/core/tools/strips.mjs --as O1       takes its own turn. 20 seconds
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve, verdict } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2)), root = findRoot(import.meta.dirname);
await takeTurn();
const view = await openView(root, args.as, 'strips'), { server, url } = await serve(root, view.dir), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', args.as ?? 'main') });
let code = 0;
const seen = {};
try {
  const look = async (way) => {
    const { page, problems } = await openGame(browser, url, { width: 640, height: 360, query: new URLSearchParams({ harness: '', q: 'high', seed: 1 }) });
    const r = await page.evaluate(async (way) => {
      const h = window.__bluehour, e = h.engine, { scene, camera } = e.ctx;
      let any;
      scene.traverse((o) => { if (!any && o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry.index) any = o; });
      const up = (o, type) => { let c = o.constructor; while (Object.getPrototypeOf(c).name && Object.getPrototypeOf(c).prototype && type in Object.getPrototypeOf(c).prototype) c = Object.getPrototypeOf(c); return c; };
      const Geometry = up(any.geometry, 'isBufferGeometry' in any.geometry ? 'computeVertexNormals' : ''), Attribute = up(any.geometry.attributes.position, 'applyMatrix4');
      // A bumpy sheet, 400 x 400 corners in four attributes and an index: about 9 MB.
      const n = 400, pos = new Float32Array(n * n * 3), index = new Uint32Array((n - 1) * (n - 1) * 6);
      for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++) { pos[i++] = (x / n - 0.5) * 6; pos[i++] = (y / n - 0.5) * 3; pos[i++] = Math.sin(x * 0.11) * Math.cos(y * 0.13) * 0.4; }
      for (let y = 0, i = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const a = y * n + x; index[i++] = a; index[i++] = a + 1; index[i++] = a + n; index[i++] = a + 1; index[i++] = a + n + 1; index[i++] = a + n; }
      const g = new Geometry();
      g.setAttribute('position', new Attribute(pos, 3));
      g.setIndex(new Attribute(index, 1));
      g.computeVertexNormals();
      for (const [name, a] of Object.entries(any.geometry.attributes)) if (!g.attributes[name]) g.setAttribute(name, new Attribute(new Float32Array(n * n * a.itemSize).fill(0.5), a.itemSize));
      const bytes = Object.values(g.attributes).reduce((s, a) => s + a.array.byteLength, index.byteLength);
      const mesh = new any.constructor(g, any.material);
      mesh.frustumCulled = false;
      let pictures = 0, most = 0, large = [];
      h.bot(true); await h.load({ seed: 1 }); h.perf(true); h.play();
      // Everybody plays first: what is left over from a run must not look like a fault of the strips.
      if (way !== 'strips') for (let i = 0; i < 40; i++) await new Promise(requestAnimationFrame);
      if (way === 'strips') {
        let done = false;
        const there = e.assets.stream.geometry(mesh).then(() => { done = true; });
        while (!done) { await new Promise(requestAnimationFrame); pictures++; }
        await there;
        const u = h.perf().uploads; most = u.maxMB; large = e.uploads.large.slice(0, 5);
      }
      await h.shot('street');
      if (way !== 'nothing') {
        mesh.position.copy(camera.getWorldPosition(camera.position.clone())).add(camera.getWorldDirection(camera.position.clone()).multiplyScalar(6));
        scene.add(mesh);
      }
      await h.step(2);
      const png = new Uint8Array(await (await h.capture('image/png', 1, 0)).arrayBuffer());
      return { bytes, pictures, most, large, png: Array.from(png) };
    }, way);
    seen[way] = { ...r };
    code ||= verdict(await page.evaluate(() => window.__bluehour.info()), problems, 'webgpu');
    await page.close();
  };
  await look('strips'); // alone: a page that is not drawn sends its strips by the clock, many to a picture nobody sees
  await look('whole');
  await look('nothing');
  const { strips, whole, nothing } = seen, mb = strips.bytes / 1048576;
  console.log(`${mb.toFixed(1)} MB of corners in ${strips.pictures} pictures, at most ${strips.most.toFixed(2)} MB in one`);
  if (strips.most > 1 || strips.pictures < mb / 1) { console.log(`FAIL  more than 1 MB in one picture: ${strips.large.join('; ')}`); code = 1; }
  // Not the same bytes: rounding goes the other way here and there, by one step of 255, and a glint in the wet a few steps. A missing strip is far more than that.
  const raw = (v) => sharp(Buffer.from(v.png)).removeAlpha().raw().toBuffer(), a = await raw(strips), b = await raw(whole), c = await raw(nothing);
  const apart = (x, y) => { let n = 0, most = 0; for (let i = 0; i < x.length; i++) { const d = Math.abs(x[i] - y[i]); if (d) n++; if (d > most) most = d; } return { n, most }; };
  const d = apart(a, b), e = apart(b, c);
  console.log(`against one go: ${d.n} of ${a.length} values differ, at most by ${d.most}. Without the model: ${e.n}, by ${e.most}`);
  if (d.most > 12 || d.n > a.length / 50) { console.log('FAIL  it looks different from the same model uploaded in one go'); code = 1; }
  for (const [k, v] of Object.entries(seen)) fs.writeFileSync(path.join(root, `out/O1/strips-${k}.png`), Buffer.from(v.png));
  if (e.n < a.length / 50) { console.log('FAIL  the model is not in the picture, so this proves nothing'); code = 1; }
} catch (e) { console.error(String(e.message ?? e)); code = 1; }
await browser.close();
await server.close();
console.log(code ? 'HAS ERRORS' : 'GOOD');
process.exit(code);
