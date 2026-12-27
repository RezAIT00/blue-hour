// Every file under public/ and art/ is either in docs/ASSETS.csv with a licence we may use, or made by a script we can name.
import fs from 'node:fs';
import path from 'node:path';
import { git, ownership } from './view.mjs';

// Written by hand by us: code, notes and settings. Everything else must be accounted for.
const ours = /\.(py|mjs|cjs|js|ts|tsx|sh|c|cc|cpp|h|hpp|glsl|wgsl|md|txt|csv|json|toml|yml|yaml|cfg|gitignore|gitkeep)$/i;
// JSON that holds data taken from somewhere is an asset, whatever its ending: anything this large was not typed.
const TYPED = 200 * 1024;

/** `a/b/*.png`, `a/**`, or a plain path. */
export function matcher(glob) {
  const body = glob.trim().replaceAll('\\', '/').split(/(\*\*\/?|\*|\?)/).map((p) => (p.startsWith('**') ? '.*' : p === '*' ? '[^/]*' : p === '?' ? '[^/]' : p.replace(/[.+^${}()|[\]]/g, '\\$&'))).join('');
  return new RegExp(`^${body}$`, 'i');
}
/** Splits one line of CSV with quotes. */
export function csv(line) {
  const out = [''];
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (quoted && line[i + 1] === '"') { out[out.length - 1] += '"'; i++; } else quoted = !quoted; }
    else if (c === ',' && !quoted) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim());
}
/** 'yes', 'credit' (yes, with a credit), or why not. */
export function licence(text) {
  const t = text.toLowerCase();
  if (!t) return 'no licence given';
  if (/non.?commercial|\bnc\b|by-nc/.test(t)) return 'not for commercial use';
  if (/no.?deriv|\bnd\b|by-nd/.test(t)) return 'no changes allowed';
  if (/\bgpl|agpl|lgpl|share.?alike|by-sa/.test(t)) return 'share-alike or GPL: ask the orchestrator';
  if (/editorial|personal use|unknown|unclear|\?|all rights reserved|royalty.?free$|fair use/.test(t)) return `"${text}" does not allow this use`;
  if (/cc0|public domain|unlicense|0bsd|apache|\bmit\b|bsd|zlib|\bisc\b|ofl|free for (all|any) uses?|cmu/.test(t)) return 'yes';
  if (/cc.?by|attribution/.test(t)) return 'credit';
  return `"${text}" is not a licence this tool knows: read it and tell A15`;
}

export function rights(root) {
  // The verdict is about what is on main. Files that are not committed yet are listed as a warning.
  const listFiles = (...how) => git(root, ['ls-files', '-z', ...how, '--', 'public', 'art']).split('\0').filter((f) => f && fs.existsSync(path.join(root, f)));
  const files = listFiles('--cached'), loose = listFiles('--others', '--exclude-standard');
  const own = ownership(root, 'ALL');
  const assets = fs.readFileSync(path.join(root, 'docs/ASSETS.csv'), 'utf8').split(/\r?\n/).slice(1).filter((l) => l.trim()).map((line) => {
    const [file, url, author, lic, changes, by] = csv(line);
    return { line, globs: file.split(';').map((f) => f.trim()).filter(Boolean), url, author, lic, by };
  });
  const problems = [], credits = [];
  for (const a of assets) {
    const ok = licence(a.lic ?? '');
    if (ok === 'credit') credits.push(`${a.globs.join(', ')}: ${a.author}`);
    else if (ok !== 'yes') problems.push({ owner: a.by, file: a.globs.join('; '), why: ok });
    if (!/^https?:\/\//.test(a.url ?? '')) problems.push({ owner: a.by, file: a.globs.join('; '), why: 'no source address in ASSETS.csv' });
  }
  const listed = assets.flatMap((a) => a.globs.map((g) => ({ test: matcher(g.endsWith('/') ? `${g}**` : g), a })));
  // GENERATED.txt in any folder of public/ or art/: "<files, relative to this folder>  <-  <script, from the project root>".
  const made = [];
  for (const f of [...files, ...loose].filter((x) => path.basename(x) === 'GENERATED.txt')) {
    const base = path.posix.dirname(f);
    for (const line of fs.readFileSync(path.join(root, f), 'utf8').split(/\r?\n/)) {
      const at = /^\s*([^#].*?)\s*<-\s*(\S+)/.exec(line);
      if (!at) continue;
      const script = at[2];
      if (!files.includes(script) && !loose.includes(script) && !git(root, ['ls-files', '--', script]).trim()) problems.push({ owner: own.ownerOf(f), file: f, why: `names ${script}, which does not exist in the project` });
      for (const g of at[1].split(',')) made.push({ test: matcher(`${base}/${g.trim()}`), script });
    }
  }
  let typed = 0, fromList = 0, generated = 0;
  const open = [], soon = [];
  for (const f of loose) if (!listed.some((l) => l.test.test(f)) && !made.some((g) => g.test.test(f)) && !(ours.test(f) && fs.statSync(path.join(root, f)).size < TYPED)) soon.push(f);
  for (const f of files) {
    if (path.basename(f) === 'GENERATED.txt') continue;
    if (listed.some((l) => l.test.test(f))) fromList++;
    else if (made.some((g) => g.test.test(f))) generated++;
    else if (ours.test(f) && fs.statSync(path.join(root, f)).size < TYPED) typed++;
    else open.push({ owner: own.ownerOf(f) ?? '?', file: f, why: 'in neither ASSETS.csv nor a GENERATED.txt' });
  }
  problems.push(...open);
  const byOwner = Object.groupBy(problems, (p) => p.owner || '?');
  for (const [owner, items] of Object.entries(byOwner)) console.log(`  ${owner}: ${items.length}\n${items.slice(0, 8).map((p) => `    ${p.file}: ${p.why}`).join('\n')}${items.length > 8 ? `\n    and ${items.length - 8} more` : ''}`);
  if (soon.length) {
    const count = Object.entries(Object.groupBy(soon, (f) => own.ownerOf(f) ?? '?')).map(([o, l]) => `${o} ${l.length}`).join(', ');
    console.log(`  not committed yet and not accounted for: ${count}`);
  }
  if (credits.length) console.log(`  must be credited: ${credits.join(' | ')}`);
  return { ok: problems.length === 0, value: { files: files.length, fromList, generated, typed, problems, credits, uncommitted: soon }, say: `${files.length} files in public/ and art/: ${fromList} from ASSETS.csv, ${generated} made by a named script, ${typed} small text files of our own, ${problems.length} problem(s)` };
}
