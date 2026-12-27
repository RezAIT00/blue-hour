// Checks an owner's files on top of main and commits only that owner's paths.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { list, parseArgs } from '../lib/args.mjs';
import { check, report } from '../lib/check.mjs';
import { leftOut } from '../lib/left.mjs';
import { findRoot, git, ownership } from '../lib/view.mjs';

const args = parseArgs(process.argv.slice(2), ['dry', 'full']);
const root = findRoot(import.meta.dirname);
const { as } = args;
const message = args.m ?? args.message;
if (!as || as === 'ALL') throw new Error('commit needs an owner: --as O5. Two who agreed on a change that only works together: --as A07,A08');
if (!message) throw new Error('commit needs a message: -m "O5: what changed"');
const who = as.replaceAll(',', '+');
const text = message.startsWith(`${who}:`) ? message : `${who}: ${message}`;
const own = ownership(root, as);

if (git(root, ['branch', '--show-current']).trim() !== 'main') throw new Error('the shared checkout is not on main. Tell O1 before doing anything.');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Sixteen people share one index. Wait for the lock instead of failing. */
async function gitRetry(argv) {
  for (let i = 0; ; i++) {
    const r = spawnSync('git', argv, { cwd: root, encoding: 'utf8', windowsHide: true });
    if (r.status === 0) return r.stdout;
    if (!/index\.lock|cannot lock ref|Unable to create/i.test(r.stderr) || i >= 60) throw new Error(`git ${argv[0]}: ${r.stderr || r.stdout}`);
    await sleep(300 + Math.random() * 900);
  }
}

// Better no commit than one that says more than it holds: what would be left out is named before anything else happens.
const plain = (f) => path.relative(root, path.resolve(root, f)).replaceAll('\\', '/'), foreign = own.except.map((x) => x.replace(/^:\(exclude,literal\)/, '')).filter((f) => !f.endsWith('/')); // a whole folder of somebody else inside ours (tools/critic/) is never meant
const inside = foreign.length ? git(root, ['status', '--porcelain', '-z', '--no-renames', '--untracked-files=all', '--', ...foreign]).split('\0').filter(Boolean).map((l) => l.slice(3)) : [];
const missing = leftOut(own, { named: [args[''], ...args._].filter(Boolean).map(plain), inside, leave: list(args.leave).map(plain), exists: (f) => fs.existsSync(path.join(root, f)) || git(root, ['ls-files', '--', f]).trim() !== '' });
if (missing.length) {
  console.error(`Not committed. This commit would not hold what you may think it holds:\n  ${missing.join('\n  ')}`);
  console.error(`If such a file belongs to your change: ask its owner, then --as ${as},THEIRS. If it has nothing to do with it: --leave ${inside.join(',') || 'the file'}`);
  process.exit(1);
}

const candidates = [...own.paths, ...own.table.shared, ...own.except];
const changed = () => git(root, ['status', '--porcelain', '-z', '--no-renames', '--untracked-files=all', '--', ...candidates]).split('\0').filter(Boolean).map((l) => l.slice(3)).filter((f) => !f.startsWith('out/'));
if (!changed().length) {
  console.log(`nothing to commit in ${as}'s paths`);
  process.exit(0);
}

const before = { files: '' };
let moved = false;
for (let attempt = 1; ; attempt++) {
  const now = changed().sort(), same = attempt > 1 && now.join() === before.files && moved;
  const result = await check(root, as, args.full ? {} : { files: now, again: same });
  report(result, as);
  if (!result.ok) {
    console.error('Not committed.');
    process.exit(1);
  }
  // Somebody else committed, or you saved a file, while the check ran: check the new combination.
  // If only main has moved, types and rules are looked at again. If you saved something, the tests as well.
  before.files = now.join();
  moved = result.view.stamp() === result.stamp;
  if ((git(root, ['rev-parse', 'main']).trim() !== result.view.head || !moved) && attempt < 4) continue;
  break;
}
const files = changed();
/** Shared files travel with whoever commits first, so ours can be in main before we get there. */
const carried = () => { console.log(`nothing left to commit in ${as}'s paths: somebody else's commit has just taken them to main`); process.exit(0); };
// With an empty list `git add -A` would stage the files of everybody.
if (!files.length) carried();
if (args.dry) {
  console.log(`would commit "${text}"\n${files.join('\n')}`);
  process.exit(0);
}
// Large commits exceed the Windows command line, so the list goes through a file.
const listFile = path.join(root, 'out/tmp', `commit-${process.pid}`);
fs.mkdirSync(path.dirname(listFile), { recursive: true });
fs.writeFileSync(listFile, files.join('\0'));
const spec = [`--pathspec-from-file=${listFile}`, '--pathspec-file-nul'];
try {
  await gitRetry(['add', '-A', ...spec]);
  await gitRetry(['commit', '-q', '-m', text, '--only', ...spec]);
} catch (e) {
  if (changed().length) throw e;
  fs.rmSync(listFile, { force: true });
  carried();
} finally {
  fs.rmSync(listFile, { force: true });
}
console.log(`${git(root, ['log', '-1', '--format=%h %s']).trim()}  (${files.length} file${files.length > 1 ? 's' : ''})`);
