import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { single } from './single.mjs';
import { openView, ownership } from './view.mjs';

const run = (root, cwd, args) => new Promise((resolve) => {
  const child = spawn(process.execPath, args, { cwd, windowsHide: true, env: { ...process.env, NO_COLOR: '1', CI: '1' } });
  let text = '';
  child.stdout.on('data', (d) => { text += d; });
  child.stderr.on('data', (d) => { text += d; });
  child.on('close', (code) => resolve({ code, text }));
});

const typecheck = (root, dir) => run(root, dir, [path.join(root, 'node_modules/typescript/bin/tsc'), '--noEmit', '--pretty', 'false', '-p', path.join(dir, 'tsconfig.json')]);

/** The tools are plain JavaScript and tsc has no types for half of what they use. But a name that nobody declared or imported is always a mistake. */
async function toolNames(root, dir) {
  const { code, text } = await run(root, dir, [path.join(root, 'node_modules/typescript/bin/tsc'), '--noEmit', '--pretty', 'false', '-p', path.join(dir, 'tools/tsconfig.json')]);
  const lines = text.split('\n').map((l) => l.trim());
  // Without a single known complaint the compiler did not read the tools at all, and that must not pass.
  if (code !== 0 && !lines.some((l) => /^tools\/.*error TS/.test(l))) return [`error tools were not read: ${text.slice(-600)}`];
  return lines.filter((l) => /error TS(2304|2552|2451|1\d{3}):/.test(l) && !/error TS1064/.test(l));
}

async function unitTests(root, dir, only = null) {
  if (only && !only.length) return { total: 0, failed: [] };
  const report = path.join(dir, 'vitest.json');
  fs.rmSync(report, { force: true });
  const { code, text } = await single(path.join(root, 'out/tmp/tests.lock'), () => run(root, dir, [path.join(root, 'node_modules/vitest/vitest.mjs'), ...(only ? ['related', ...only, '--run'] : ['run']), '--root', dir, `--maxWorkers=${process.env.BLUEHOUR_WORKERS ?? 2}`, '--passWithNoTests', '--reporter=json', `--outputFile=${report}`]));
  let failed = [];
  let total = 0;
  try {
    const data = JSON.parse(fs.readFileSync(report, 'utf8'));
    total = data.numTotalTests;
    for (const file of data.testResults) {
      const name = path.relative(dir, file.name).replaceAll('\\', '/');
      if (file.status === 'failed' && !file.assertionResults.some((a) => a.status === 'failed')) failed.push({ file: name, test: '(could not run)', message: file.message ?? '' });
      for (const a of file.assertionResults) if (a.status === 'failed') failed.push({ file: name, test: a.fullName, message: (a.failureMessages ?? []).join('\n') });
    }
  } catch {
    if (code !== 0) failed = [{ file: '(vitest)', test: 'did not run', message: text.slice(-3000) }];
  }
  if (code !== 0 && !failed.length) failed = [{ file: '(vitest)', test: 'did not finish', message: text.slice(-3000) }];
  return { total, failed };
}

/** Contract rules that a compiler cannot see. */
function lint(dir, own) {
  const found = [];
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const file = `${rel}/${e.name}`;
      if (e.isDirectory()) walk(file);
      else if (/\.ts$/.test(e.name)) read(file);
    }
  };
  const read = (file) => {
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    const me = own.moduleOf(file);
    text.split('\n').forEach((line, i) => {
      const at = `${file}(${i + 1})`;
      if (/\bMath\.random\s*\(/.test(line)) found.push({ file, text: `${at}: Math.random is banned in src. Use ctx.random('name').` });
      const m = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/.exec(line);
      if (!m || me === 'O1' || file === 'src/runner/index.ts' || file.endsWith('.test.ts')) return;
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), m[1]));
      if (target.startsWith('src/contracts')) return;
      const other = own.moduleOf(target) ?? own.moduleOf(`${target}/`) ?? own.moduleOf(`${target}.ts`);
      if (other && other !== me) found.push({ file, text: `${at}: imports ${target}, which belongs to ${other}. Modules only share src/contracts.` });
    });
  };
  walk('src');
  return found;
}

/**
 * For a commit: which tests can the changed files break? `null` means all of them. The full set runs on every new head of main (O1's watcher).
 * vitest follows imports. A test that reads files or bundles code by itself is invisible to it, so those run when they lie beside a changed file or name its folder.
 */
export function testsFor(root, dir, files) {
  if (files.every((f) => f.startsWith('docs/'))) return [];
  if (files.some((f) => /^(src\/(contracts|core)\/|tools\/(lib\/(check|view|args)|owners|tsconfig)|tests\/|package|tsconfig|vite)/.test(f) || !fs.existsSync(path.join(root, f)))) return null; // a deleted file: all of them
  const code = files.filter((f) => /^src\/.*\.(ts|json|mjs)$/.test(f));
  const folders = new Set(files.map((f) => f.split('/').slice(0, 3)).map((p) => (/\.\w+$/.test(p.at(-1)) ? p.slice(0, -1) : p).join('/')));
  const near = [];
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const file = `${rel}/${e.name}`;
      if (e.isDirectory()) walk(file);
      else if (/\.test\.ts$/.test(e.name)) {
        const beside = [...folders].some((x) => file.startsWith(`${x}/`));
        const text = beside ? '' : fs.readFileSync(path.join(dir, file), 'utf8'), blind = /node:fs|bundle|child_process|\.mjs['"]/.test(text);
        // `../../../public/runner/..` names the folder as well as `public/runner/..` does.
        if (beside || (blind && [...folders].some((x) => text.includes(x) || (x.startsWith('src/') && text.includes(`/${x.slice(4)}/`))))) near.push(file);
      }
    }
  };
  for (const top of ['src', 'art', 'tests']) if (fs.existsSync(path.join(dir, top))) walk(top);
  // Roads, moves and rules are bundled by the solver's tests, whoever asks.
  if (files.some((f) => /^src\/(track|movement|rules|camera)\//.test(f))) near.push(...['src/track/solver/solver.test.ts', 'src/track/track.test.ts'].filter((f) => fs.existsSync(path.join(dir, f))));
  return [...new Set([...code, ...near])];
}

/**
 * Type-check, unit tests and contract rules on the owner's view.
 * A failure that main already has is reported but does not stop you: it is somebody else's to fix.
 */
export async function check(root, as, { files = null, again = false } = {}) {
  const began = Date.now();
  const own = ownership(root, as);
  const view = await openView(root, as, 'check');
  const stamp = view.stamp();
  // `again`: only main has moved since the last look at the same files, so types and rules are enough here.
  const only = files ? (again ? [] : testsFor(root, view.dir, files)) : null, papers = files?.every((f) => f.startsWith('docs/')), clean = { code: 0, text: '' };
  // At most two busy processes for each person (G2, rule 4): the compiler first, then the tests with two workers.
  const [types, tools] = papers ? [clean, []] : await Promise.all([typecheck(root, view.dir), files && !files.some((f) => f.startsWith('tools/')) ? [] : toolNames(root, view.dir)]);
  const tests = await unitTests(root, view.dir, only);
  const problems = [];
  for (const line of [...types.text.split('\n'), ...tools]) {
    const m = /^([^()]+)\(\d+,\d+\): (error .*)$/.exec(line.trim());
    if (m) problems.push({ kind: 'types', key: `${m[1]}|${m[2]}`, file: m[1].replaceAll('\\', '/'), text: line.trim() });
    else if (/^error /.test(line)) problems.push({ kind: 'types', key: line, file: '(tsc)', text: line });
  }
  if (types.code !== 0 && !problems.length) problems.push({ kind: 'types', key: 'tsc', file: '(tsc)', text: types.text.slice(-2000) });
  for (const f of tests.failed) problems.push({ kind: 'tests', key: `${f.file}|${f.test}`, file: f.file, text: `${f.file}: ${f.test}\n    ${f.message.split('\n').slice(0, 6).join('\n    ')}` });
  for (const l of lint(view.dir, own)) problems.push({ kind: 'rules', key: l.text, file: l.file, text: l.text });

  let inherited = [];
  const foreign = as ? problems.filter((p) => !own.owns(p.file)) : [];
  if (foreign.length) {
    // Does main have them too? Only what failed here is looked at there: a broken rule costs a second, not a minute of tests.
    const has = (kind) => foreign.some((p) => p.kind === kind);
    const base = await openView(root, null, 'check');
    const [t, u, n] = [has('types') ? await typecheck(root, base.dir) : clean, has('tests') ? await unitTests(root, base.dir) : { failed: [] }, has('types') ? await toolNames(root, base.dir) : []];
    const known = new Set(u.failed.map((f) => `${f.file}|${f.test}`));
    for (const line of [...t.text.split('\n'), ...n]) {
      const m = /^([^()]+)\(\d+,\d+\): (error .*)$/.exec(line.trim());
      if (m) known.add(`${m[1]}|${m[2]}`);
    }
    for (const l of lint(base.dir, own)) known.add(l.text);
    inherited = foreign.filter((p) => known.has(p.key));
  }
  const mine = problems.filter((p) => !inherited.includes(p));
  return {
    ok: mine.length === 0, view, stamp, mine, own, tests: tests.total, part: !!only, again, seconds: (Date.now() - began) / 1000,
    inherited: inherited.map((p) => ({ ...p, owner: own.ownerOf(p.file) })),
  };
}

export function report(result, as) {
  for (const p of result.inherited) console.error(`already broken on main (owner ${p.owner ?? '?'}): ${p.text}`);
  for (const p of result.mine) console.error(p.text);
  console.log(`${result.ok ? 'PASS' : 'FAIL'}  ${as ?? 'main'} on ${result.view.head.slice(0, 7)}: ${result.again ? 'types and rules once more, because main has moved; the tests of the look before still hold,' : `types, rules and ${result.tests}${result.part ? ' of the' : ''} tests`} in ${result.seconds.toFixed(1)} s${result.ok ? '' : `, ${result.mine.length} problem(s)`}`);
}
