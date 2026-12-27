// Which SALT of src/world/street/windows.ts gives delivery windows close enough together and enough rooms: node art/street/salt.mjs. Owner: O3
import fs from 'node:fs'; import path from 'node:path'; import { rolldown } from 'rolldown';
fs.mkdirSync('out/O3/build', { recursive: true });
fs.writeFileSync('out/O3/build/salt.ts', "export * from '../../../src/world/street/windows'; export * from '../../../src/world/street/survey'; export * from '../../../src/world/street/layout';");
const b = await rolldown({ input: 'out/O3/build/salt.ts', platform: 'node', logLevel: 'silent' }); const { output } = await b.generate({ format: 'esm' }); const code = output[0].code, all = [];
for (let salt = 0; salt < 400; salt++) {
  const file = path.resolve(`out/O3/build/salt-try.mjs`); fs.writeFileSync(file, code.replace(/(const|let|var) SALT = \d+/, `const SALT = ${salt}`));
  const m = await import(`file://${file.replaceAll('\\', '/')}?${salt}`), blocks = m.layoutOf().blocks; let worst = 0, n = 0, where = '';
  for (const [id, q] of Object.entries(blocks)) for (const side of ['right', 'left']) { const at = [0, ...q.hatches.filter((h) => h.side === side).map((h) => h.at), q.length]; n += at.length; for (let i = 1; i < at.length; i++) { const g = (at[i] - at[i - 1]) * (side === 'right' ? 1 : 0.62); if (g > worst) { worst = g; where = `${id} ${side} ${at[i - 1].toFixed(0)}-${at[i].toFixed(0)}`; } } }
  const lofts = new Set(); let lit = 0; for (const lot of m.BLOCKS.canalGrand.lots) for (let s = 1; s < Math.min(4, lot.storeys.length); s++) for (const u of m.usesOf(lot, s)) if (lot.id !== '28-30' && lot.at > 50 && u.what !== 'dark') { lofts.add(u.what); lit++; }
  all.push({ salt, where, worst: +worst.toFixed(1), hatches: n, lofts: lofts.size, lit });
}
const good = all.filter((a) => a.lofts >= 4).sort((a, b) => a.worst - b.worst); console.table(good.slice(0, 12));
