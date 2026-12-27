// The real game without a picture, set up as the engine does it: all four worlds (a hazard that is missing makes another street) and the seeded chance of the engine. O4.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { openView } from '../../tools/lib/view.mjs';
const root = path.resolve(import.meta.dirname, '../..'), view = await openView(root, 'O4', 'check'), at = (p) => JSON.stringify(path.join(view.dir, p).replaceAll('\\', '/')), file = path.join(root, `out/O4/work/headless-${process.pid}.mjs`), from = path.join(view.dir, `src/courier/headless-${process.pid}.mjs`);
const makes = { game: 'src/game', street: 'src/world/street', machines: 'src/world/machines', objects: 'src/world/objects', fx: 'src/fx', courier: 'src/courier' };
fs.writeFileSync(from, `export * from ${at('src/game/shapes.ts')}; export { House } from ${at('src/game/house.ts')}; export { RandomStreams } from ${at('src/core/random.ts')}; export { Motion } from ${at('src/courier/motion.ts')}; export { BONES, N } from ${at('src/courier/rig.ts')};\n${Object.entries(makes).map(([k, p]) => `export { create as ${k} } from ${at(`${p}/index.ts`)};`).join('\n')}`);
try { await build({ root: view.dir, configFile: path.join(view.dir, 'vite.config.mjs'), logLevel: 'silent', publicDir: false, ssr: { noExternal: true }, build: { ssr: from, outDir: path.dirname(file), emptyOutDir: false, copyPublicDir: false, minify: false, target: 'node22', rolldownOptions: { output: { entryFileNames: path.basename(file), codeSplitting: false } } } }); } finally { fs.rmSync(from, { force: true }); }
export const m = await import(pathToFileURL(file)); fs.rmSync(file);
/** `fx`, `seeded`, `more` switch one difference each on or off, for same.mjs; whoever wants the game leaves them alone. */
export async function house({ fx = true, seeded = true, more = false } = {}) {
  const h = await new m.House({ game: m.game(), courier: m.courier(), street: m.street(), worlds: [m.objects(), m.machines(), ...(fx ? [m.fx()] : [])] }).init(), chance = new m.RandomStreams(), start = h.start.bind(h), { courier } = h.parts, simulate = courier.simulate.bind(courier);
  if (seeded) h.ctx.random = chance.next;
  h.start = (seed) => { chance.reset(seed); courier.simulate = more ? simulate : () => {}; start(seed); courier.simulate = simulate; };
  return h;
}
/** What the engine puts into its StateHash after every tick (`addToHash`). */
export const NAMES = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'qx', 'qw', 'speed', 'distance', 'altitude', 'grounded', 'modeTime', 'thrust', 'spool', 'wetness', 'score', 'tokens', 'deliveries', 'multiplier', 'timeScale', 'night', 'rain', 'events'];
export const state = ({ courier: c, run: r }, events) => [c.position.x, c.position.y, c.position.z, c.velocity.x, c.velocity.y, c.velocity.z, c.orientation.x, c.orientation.w, c.speed, c.distance, c.altitude, c.grounded ? 1 : 0, c.modeTime, c.thrust, c.spool, c.wetness, r.score, r.tokens, r.deliveries, r.multiplier, r.timeScale, r.night, r.rain, events];
