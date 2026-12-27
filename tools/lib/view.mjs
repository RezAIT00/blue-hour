// A "view" is a private copy of the project for one owner: everyone else's files as last committed on main,
// plus that owner's own paths from the working tree. Nobody's half-finished file can break anybody else.
//
// Views live in out/tmp/views (ignored by git). Committed files are stored once in out/tmp/blobs and hard-linked into
// every view, so sixteen views cost little more than one. Nothing here changes the shared working tree or the index.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const DAY = 24 * 3600 * 1000;
const LINK_ABOVE = 256 * 1024; // own files this large are linked instead of copied

const pause = new Int32Array(new SharedArrayBuffer(4));
/** While somebody commits, Windows locks git's index for a moment. That is no reason to stop: reading is tried again for 3 s. */
export function git(root, args, options = {}) {
  for (let tries = 0; ; tries++) {
    try {
      return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, windowsHide: true, ...options, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) {
      if (tries >= 15 || !/index file open failed|index\.lock|unable to (read|access).*index/i.test(String(e.stderr))) throw e;
      Atomics.wait(pause, 0, 0, 200);
    }
  }
}

/** The commit that counts as main: the newest, or the one a report holds on to with BLUEHOUR_MAIN while others go on committing. */
export const mainHead = (root) => git(root, ['rev-parse', process.env.BLUEHOUR_MAIN || 'main']).trim();

export function findRoot(from = process.cwd()) {
  // The main checkout, even when the tools themselves run from a copy inside out/tmp.
  for (let dir = path.resolve(from); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git')) && fs.existsSync(path.join(dir, 'tools/owners.json'))) return dir;
    if (path.dirname(dir) === dir) throw new Error('run this inside the bluehour project');
  }
}

/** `as` is one owner, or several ("A04,A03") to try their uncommitted work together, or ALL for the raw working tree. */
export function ownership(root, as) {
  const table = JSON.parse(git(root, ['show', 'main:tools/owners.json']));
  // The owner of tools/ works on the table itself.
  if (/^(O1|ALL)$/.test(as ?? '')) Object.assign(table, JSON.parse(fs.readFileSync(path.join(root, 'tools/owners.json'), 'utf8')));
  return owning(table, as);
}

/**
 * Who holds which file. The longest entry wins: a file that somebody lists by its exact name belongs to them alone,
 * also when it lies in somebody else's folder, and an inner folder goes before the outer one.
 */
export function owning(table, as) {
  const ids = as === 'ALL' ? Object.keys(table.owners) : as ? as.split(',') : [];
  for (const id of ids) if (!table.owners[id]) throw new Error(`unknown owner "${id}". Use one of ${Object.keys(table.owners).join(', ')}`);
  const pathsOf = (o) => table.owners[o].paths;
  const claims = Object.keys(table.owners).flatMap((id) => pathsOf(id).map((p) => ({ id, path: p })));
  const longest = (file, among) => among.reduce((best, c) => ((c.path.endsWith('/') ? file.startsWith(c.path) : file === c.path) && !(best?.path.length >= c.path.length) ? c : best), null)?.id ?? null;
  const ownerOf = (file) => longest(file, claims), folders = claims.filter((c) => c.path.endsWith('/'));
  const paths = ids.flatMap(pathsOf);
  return {
    table, ids, paths,
    /** For git, to go with `paths`: what others hold inside these folders. */
    except: claims.filter((c) => !ids.includes(c.id) && paths.some((p) => p.endsWith('/') && c.path !== p && c.path.startsWith(p))).map((c) => `:(exclude,literal)${c.path}`),
    port: ids.length ? table.owners[ids[0]].port : 0,
    owns: (file) => ids.includes(ownerOf(file)),
    ownerOf,
    /** Whose module a file is part of. One file held by a guest stays part of the module around it: face.ts (A18) may import skin.ts (A03) beside it. */
    moduleOf: (file) => longest(file, folders) ?? ownerOf(file),
  };
}

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};

/** Takes a folder no other process is using: O5-shoot-1, O5-shoot-2 ... Released when this process ends. */
function claim(base, name) {
  fs.mkdirSync(base, { recursive: true });
  for (let n = 1; n < 20; n++) {
    const dir = path.join(base, `${name}-${n}`);
    const lock = `${dir}.lock`;
    try {
      fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
    } catch {
      let pid = 0;
      try { pid = Number(fs.readFileSync(lock, 'utf8')); } catch { continue; }
      if (pid && alive(pid)) continue;
      fs.writeFileSync(lock, String(process.pid));
      if (Number(fs.readFileSync(lock, 'utf8')) !== process.pid) continue;
    }
    process.on('exit', () => { try { fs.unlinkSync(lock); } catch {} });
    return dir;
  }
  throw new Error(`too many ${name} views are in use`);
}

/** Old views and files that no view uses any more. Off (D102: no tool deletes by itself); runs only with BLUEHOUR_PRUNE=1. */
function prune(tmp) {
  if (process.env.BLUEHOUR_PRUNE !== '1') return;
  const stamp = path.join(tmp, 'pruned');
  try { if (Date.now() - fs.statSync(stamp).mtimeMs < DAY / 8) return; } catch {}
  fs.mkdirSync(tmp, { recursive: true });
  fs.writeFileSync(stamp, '');
  for (const sub of ['views', 'tools']) {
    const base = path.join(tmp, sub);
    if (!fs.existsSync(base)) continue;
    for (const name of fs.readdirSync(base)) {
      const dir = path.join(base, name);
      if (name.endsWith('.lock') || fs.existsSync(`${dir}.lock`)) continue;
      const used = fs.statSync(dir).mtimeMs;
      if (Date.now() - used > DAY) fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  const blobs = path.join(tmp, 'blobs');
  if (!fs.existsSync(blobs)) return;
  for (const two of fs.readdirSync(blobs)) {
    for (const f of fs.readdirSync(path.join(blobs, two))) {
      const file = path.join(blobs, two, f);
      const s = fs.statSync(file);
      if (s.nlink === 1 && Date.now() - s.ctimeMs > DAY / 4) fs.rmSync(file, { force: true });
    }
  }
}

/** Writes missing blobs into the store with one `git cat-file --batch`. */
async function fetchBlobs(root, store, shas) {
  const missing = [...new Set(shas)].filter((sha) => !fs.existsSync(blobPath(store, sha)));
  if (!missing.length) return;
  await new Promise((resolve, reject) => {
    const child = spawn('git', ['cat-file', '--batch'], { cwd: root, windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] });
    let at = 0, need = -1, got = 0, head = Buffer.alloc(0), out = null, tmp = '';
    child.stdout.on('data', (chunk) => {
      try {
        while (chunk.length) {
          if (need < 0) {
            head = Buffer.concat([head, chunk]);
            const nl = head.indexOf(10);
            if (nl < 0) return;
            const [sha, type, size] = head.subarray(0, nl).toString().split(' ');
            if (type !== 'blob') throw new Error(`git cat-file: ${sha} ${type}`);
            chunk = head.subarray(nl + 1);
            head = Buffer.alloc(0);
            need = Number(size);
            got = 0;
            fs.mkdirSync(path.dirname(blobPath(store, sha)), { recursive: true });
            tmp = `${blobPath(store, sha)}.${process.pid}`;
            out = fs.openSync(tmp, 'w');
          }
          const take = Math.min(need - got, chunk.length);
          if (take) fs.writeSync(out, chunk, 0, take);
          got += take;
          chunk = chunk.subarray(take);
          if (got === need && chunk.length) {
            chunk = chunk.subarray(1); // the newline after each blob
            fs.closeSync(out);
            const final = blobPath(store, missing[at]);
            if (fs.existsSync(final)) fs.unlinkSync(tmp);
            else fs.renameSync(tmp, final);
            at++;
            need = -1;
          } else if (got === need) return;
        }
      } catch (e) {
        child.kill();
        reject(e);
      }
    });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 && at === missing.length ? resolve() : reject(new Error(`git cat-file ended after ${at} of ${missing.length} files`))));
    child.stdin.end(`${missing.join('\n')}\n`);
  });
}
const blobPath = (store, sha) => path.join(store, sha.slice(0, 2), sha.slice(2));

function link(from, to) {
  try {
    fs.linkSync(from, to);
  } catch {
    fs.copyFileSync(from, to);
  }
}

/** Files on main: path -> blob sha. Links and submodules are not used here. */
function tree(root, ref) {
  const out = new Map();
  for (const line of git(root, ['ls-tree', '-r', '-z', ref]).split('\0')) {
    const m = /^(\d+) blob ([0-9a-f]+)\t(.+)$/s.exec(line);
    if (m) out.set(m[3], m[2]);
  }
  return out;
}

/** Own files that exist in the working tree now, committed or not. */
function workingFiles(root, own) {
  const present = own.paths.filter((p) => fs.existsSync(path.join(root, p)));
  if (!present.length) return [];
  return git(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...present, ...own.except]).split('\0').filter((f) => f && fs.existsSync(path.join(root, f)));
}

// Heavy sources that the running game never reads.
const skip = (file) => file.startsWith('art/') || (file.startsWith('docs/') && file !== 'docs/ASSETS.csv') || file.startsWith('out/');

/**
 * Creates or refreshes a view. Unchanged files are left alone.
 * @returns {{ dir: string, head: string, refresh: () => Promise<number>, stamp: () => string }}
 */
export async function openView(root, as, purpose) {
  const tmp = path.join(root, 'out/tmp');
  prune(tmp);
  const own = ownership(root, as);
  const dir = claim(path.join(tmp, 'views'), `${(as ?? 'MAIN').replaceAll(',', '+')}-${purpose}`);
  const manifestFile = `${dir}.json`;
  const store = path.join(tmp, 'blobs');
  let manifest = {};
  try { if (fs.existsSync(dir)) manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8')); } catch {}
  if (!fs.existsSync(dir)) manifest = {};
  fs.mkdirSync(dir, { recursive: true });

  const view = {
    dir,
    head: '',
    /** Changes whenever one of the owner's own files changes. */
    stamp: () => workingFiles(root, own).map((f) => { const s = fs.statSync(path.join(root, f)); return `${f}:${s.size}:${s.mtimeMs}`; }).join('\n'),
    async refresh() {
      view.head = mainHead(root);
      const want = new Map(); // file -> { key, from }
      const committed = tree(root, view.head);
      for (const [file, sha] of committed) if (!skip(file) && !own.owns(file)) want.set(file, { key: sha, blob: sha });
      for (const file of workingFiles(root, own)) {
        if (skip(file)) continue;
        const s = fs.statSync(path.join(root, file));
        want.set(file, { key: `w${s.size}-${s.mtimeMs}`, work: path.join(root, file), size: s.size });
      }
      await fetchBlobs(root, store, [...want.values()].filter((w) => w.blob).map((w) => w.blob));
      let changed = 0;
      for (const file of Object.keys(manifest)) {
        if (want.has(file)) continue;
        fs.rmSync(path.join(dir, file), { force: true });
        delete manifest[file];
        changed++;
      }
      for (const [file, w] of want) {
        if (manifest[file] === w.key) continue;
        const to = path.join(dir, file);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.rmSync(to, { force: true });
        if (w.blob) link(blobPath(store, w.blob), to);
        else if (w.size > LINK_ABOVE) link(w.work, to);
        else fs.copyFileSync(w.work, to);
        manifest[file] = w.key;
        changed++;
      }
      fs.writeFileSync(manifestFile, JSON.stringify(manifest));
      fs.utimesSync(dir, new Date(), new Date());
      return changed;
    },
  };
  await view.refresh();
  return view;
}
