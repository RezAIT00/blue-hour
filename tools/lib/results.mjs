// One small file per check in out/<owner>/checks. tools/done.mjs reads those of A15.
import fs from 'node:fs';
import path from 'node:path';
import { write } from './browser.mjs';
import { git, mainHead } from './view.mjs';

export const folder = (root, as) => path.join(root, 'out', (as ?? 'A15').split(',')[0], 'checks');

export function save(root, as, name, result, head) {
  const file = path.join(folder(root, as), `${name}.json`);
  write(file, JSON.stringify({ check: name, as: as ?? 'main', main: head, at: new Date().toISOString(), ...result }, null, 1));
  console.log(`${result.ok === true ? 'PASS' : result.ok === false ? 'FAIL' : 'NOT VALID'}  ${name}: ${result.say}`);
  return file;
}
/**
 * A second run of the same check on the same main stands beside the first and never takes its place: all valid runs have to pass.
 * `before` is what `load` gives for the run before, `result` the new one.
 */
export function together(before, result, head) {
  const { value } = result, now = { ok: result.ok, say: result.say, at: new Date().toISOString(), value };
  const earlier = before?.main === head ? before.runs ?? [{ ok: before.ok, say: before.say, at: before.at, value: before.value }] : [];
  const runs = [...earlier, now];
  if (runs.length === 1) return result;
  const valid = runs.filter((r) => r.ok !== null);
  const word = (r) => (r.ok === null ? 'not valid' : r.ok ? 'passes' : 'fails');
  return { ok: valid.length ? valid.every((r) => r.ok) : null, value, runs, say: runs.map((r, i) => `run ${i + 1} of ${runs.length} ${word(r)}: ${r.say}`).join('. ') };
}
export function load(root, name, as = 'A15') {
  try { return JSON.parse(fs.readFileSync(path.join(folder(root, as), `${name}.json`), 'utf8')); } catch { return null; }
}
/** True when nothing the game is made of has changed on main since that commit. */
export function current(root, sha, paths = ['src', 'public', 'index.html', 'package.json', 'vite.config.mjs']) {
  try {
    return git(root, ['diff', '--name-only', sha, mainHead(root), '--', ...paths]).trim() === '';
  } catch { return false; }
}
