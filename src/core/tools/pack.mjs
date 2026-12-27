// Puts together what is handed out: the web build as a folder and as a zip, the film, the covers, the lines for a post, how to put it on a web host.
//   node src/core/tools/pack.mjs [--name final] [--film path.mp4] [--covers folder] [--play https://...]
// First `node src/core/tools/release.mjs --name final` on main: that builds the game and proves it. This tool copies what it proved and uploads nothing.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../../tools/lib/args.mjs';
import { findRoot } from '../../../tools/lib/view.mjs';
import { works } from './credits.mjs';

const args = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname), MB = 1048576;
const site = path.join(root, 'out/release', args.name ?? 'final', 'some/folder'), out = path.join(root, 'out/release/ready'), web = path.join(out, 'web');
if (!fs.existsSync(path.join(site, 'index.html'))) { console.error(`there is no build in ${site}`); process.exit(1); }
const list = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).replaceAll('\\', '/')).sort();
const print = (dir) => { const h = createHash('sha256'); for (const f of list(dir)) h.update(f).update(fs.readFileSync(path.join(dir, f))); return h.digest('hex').slice(0, 16); };

fs.rmSync(web, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.cpSync(site, web, { recursive: true });
const files = list(web), bytes = files.reduce((s, f) => s + fs.statSync(path.join(web, f)).size, 0);
if (print(web) !== print(site)) throw new Error('the copy differs from what was proved');
const title = /<title>([^<]*)<\/title>/.exec(fs.readFileSync(path.join(web, 'index.html'), 'utf8'))[1], zip = path.join(out, 'web.zip');
fs.rmSync(zip, { force: true });
// The tar of Windows writes zips with forward slashes, as every web host wants them. index.html lies at the top.
execFileSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32/tar.exe'), ['-a', '-c', '-f', zip, '-C', web, ...fs.readdirSync(web)], { windowsHide: true });

const taken = [];
if (args.film) { fs.copyFileSync(path.resolve(root, args.film), path.join(out, 'film.mp4')); taken.push('film.mp4'); }
if (args.covers) for (const f of list(path.resolve(root, args.covers)).filter((x) => /^cover[^/]*\.(png|jpe?g)$/.test(x))) { fs.copyFileSync(path.join(path.resolve(root, args.covers), f), path.join(out, f)); taken.push(f); }

const credit = works(fs.readFileSync(path.join(root, 'docs/ASSETS.csv'), 'utf8')), by = credit.filter((w) => /^CC BY/i.test(w.licence)), free = credit.filter((w) => !/^CC BY/i.test(w.licence));
const names = (l) => [...new Set(l.map((w) => w.author))].join('; ');
fs.writeFileSync(path.join(out, 'post.txt'), `CREDITS LINE FOR A POST
Walking and running: 100STYLE by ${names(by)} (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/), changed. Also in it, CC0: ${names(free)}. Made with three.js.
${args.play ? `\nPLAY\n${args.play}\n` : ''}
The line has to stand where the film or the game is shown, or in the first answer to the post. In the game itself everything stands on the page credits.html.
`);
// release.mjs notes beside the site which commit it built.
const note = path.join(root, 'out/release', args.name ?? 'final', 'commit.txt'), commit = fs.existsSync(note) ? `commit ${fs.readFileSync(note, 'utf8').trim()}` : 'an unknown commit';
const kinds = [...new Set(files.map((f) => path.extname(f)))].sort();
fs.writeFileSync(path.join(out, 'HOST.txt'), `${title}, how to put it on a web host

Upload everything inside the folder web (or unpack web.zip there). It may lie at the top of a site or in any folder: all its addresses are relative.
${files.length} files, ${(bytes / MB).toFixed(0)} MB in all. A first visit loads about 30 MB before the game starts, the rest while playing.

It needs
- https. Without it browsers give no WebGPU and the game falls back to the simpler picture of WebGL2. (http://localhost counts as safe.)
- file names exactly as they are, upper and lower case.
- nothing else: no database, no special headers, no rewriting of addresses.

It is nicer with
- these kinds of files known to the server: ${kinds.join(' ')}. Unknown ones may be sent as application/octet-stream. .wasm should be application/wasm, .mjs and .js text/javascript.
- compression (gzip or Brotli) for .js, .json, .html, .glb and .bin.
- long caching for the folder assets, whose names change with their content, and none for index.html.

Tested in Chrome on Windows, with WebGPU and with WebGL2. Every browser with WebGPU gets the full picture, one without it WebGL2 on the quality Low. Mouse, keys, touch and gamepad.
Build ${print(web)} of ${commit}.
`);
console.log(`READY  ${out}\n  web ${files.length} files, ${(bytes / MB).toFixed(1)} MB; web.zip ${(fs.statSync(zip).size / MB).toFixed(1)} MB; post.txt; HOST.txt${taken.length ? `; ${taken.join('; ')}` : ''}${args.film ? '' : '\n  no film named (--film)'}${args.covers ? '' : '\n  no covers named (--covers)'}`);
