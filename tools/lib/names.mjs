// Looks for the names of other games, films and their characters in code, page, metadata and assets.
// The brief forbids such names in the project, so this file holds only fingerprints of them.
// A fingerprint for one more name: node -e "import('./tools/lib/names.mjs').then((m) => console.log(m.fingerprint('the name')))"
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { git, ownership } from './view.mjs';
import { known } from './names-known.mjs';

export const normal = (s) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '');
/** One-word names are marked, so that "lux or" is not taken for a place in Egypt. */
const hash = (s, words) => createHash('sha256').update(`spillway:${words > 1 ? '' : '1:'}${s}`).digest('hex').slice(0, 14);
export const fingerprint = (s) => hash(normal(s), s.trim().split(/\s+/).length);
const list = new Set(known);
const LONGEST = 5; // words

/** Runs of one to five words that stand together, with camelCase and snake_case taken apart. */
export function phrases(text) {
  const out = new Map();
  for (const line of text.split(/[\n\r.,;:!?"'`(){}[\]<>=|/\\+*&%$#@~^]+/)) {
    const words = line.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9\u00c0-\u024f]+/).filter(Boolean);
    for (let i = 0; i < words.length; i++) {
      let s = '';
      for (let n = 0; n < LONGEST && i + n < words.length; n++) {
        s += normal(words[i + n]);
        if (s.length < 4 || s.length > 40) continue;
        const key = n ? s : `1:${s}`;
        if (!out.has(key)) out.set(key, line.trim().slice(0, 100));
      }
    }
  }
  return out;
}
const checked = new Map();
export function find(text) {
  const hits = [];
  for (const [s, where] of phrases(text)) {
    let bad = checked.get(s);
    if (bad === undefined) {
      const word = s.startsWith('1:') ? s.slice(2) : s;
      // A single word may also be a longer name written together.
      checked.set(s, (bad = list.has(hash(word, s === word ? 2 : 1)) || (s !== word && list.has(hash(word, 2)))));
    }
    if (bad) hits.push(where);
  }
  return hits;
}
/** Readable text inside a binary file: names, authors and comments that tools leave behind. */
const strings = (bytes) => (bytes.toString('latin1').match(/[\x20-\x7e]{6,}/g) ?? []).filter((s) => /[a-z]{3}/i.test(s)).join('\n');

export function names(root) {
  const files = git(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0').filter((f) => f && fs.existsSync(path.join(root, f)));
  const own = ownership(root, 'ALL');
  const hits = [];
  for (const f of files) {
    for (const where of find(f)) hits.push({ owner: own.ownerOf(f), file: f, where: `file name: ${where}` });
    if (f === 'package-lock.json') continue;
    const bytes = fs.readFileSync(path.join(root, f));
    const binary = bytes.subarray(0, 8000).includes(0);
    // Names in binary files sit in the first and last part: headers, JSON of a GLB, text chunks of a PNG.
    const text = !binary ? bytes.toString('utf8') : strings(bytes.length > 4e6 ? Buffer.concat([bytes.subarray(0, 2e6), bytes.subarray(-2e6)]) : bytes);
    for (const where of find(text)) hits.push({ owner: own.ownerOf(f), file: f, where });
  }
  for (const line of git(root, ['log', '--format=%h %s %b']).split('\n')) for (const where of find(line)) hits.push({ owner: 'commit message', file: line.slice(0, 7), where });
  for (const h of hits.slice(0, 20)) console.log(`  ${h.owner ?? '?'}  ${h.file}: ${h.where}`);
  return { ok: hits.length === 0, value: { files: files.length, fingerprints: list.size, hits }, say: `${files.length} files and all commit messages against ${list.size} names: ${hits.length} hit(s). This finds words, not likeness: that is judged by eye` };
}
