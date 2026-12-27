// The page credits.html, made from docs/ASSETS.csv and the licences of the software inside, so that it is never out of date. Used by vite.config.mjs.
// Only rows whose file lies in public/ or src/ are shown: what was looked at and never shipped names nobody. A licence that is not allowed stops the build.
import fs from 'node:fs';
import path from 'node:path';

const FREE = /^(CC0|CC BY( \d|\b(?!-))|MIT|OFL|SIL OFL|Apache-2\.0|own)/i, FORBIDDEN = /\bN[CD]\b|noncommercial|noderiv|share ?alike|\bSA\b/i;
const escape = (t) => t.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/** Rows of a table with commas, quotes around what holds a comma. */
export function rows(text) {
  const out = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false; } else if (c === '"') quoted = true;
    else if (c === ',' || c === '\n') { out.at(-1).push(cell.trim()); cell = ''; if (c === '\n') out.push([]); } else if (c !== '\r') cell += c;
  }
  out.at(-1).push(cell.trim());
  const [head, ...rest] = out.filter((r) => r.some(Boolean));
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

/** One line for every work, however many files were made from it. Throws when a licence is missing or not allowed. */
export function works(csv) {
  const found = new Map();
  for (const r of rows(csv)) {
    if (!/^(public|src)\//.test(r.file)) continue;
    if (/^software/i.test(r.what)) continue; // stands further down with its whole licence
    if (!FREE.test(r.licence) || FORBIDDEN.test(r.licence)) throw new Error(`docs/ASSETS.csv: "${r.licence}" of ${r.file} may not be shipped`);
    if (/^own/i.test(r.licence)) continue;
    if (!/^https:\/\/\S+$/.test(r.source) || !r.author) throw new Error(`docs/ASSETS.csv: ${r.file} has no author, or its source is no plain address`);
    const one = found.get(r.source) ?? { ...r, whats: new Set(), changes: new Set() };
    one.what = [...one.whats.add(r.what)].join('; ');
    if (r.changes) one.changes.add(r.changes);
    found.set(r.source, one);
  }
  return [...found.values()].sort((a, b) => a.author.localeCompare(b.author));
}

const licence = (text) => { const [, name, url] = /^(.*?)\s*(https:\/\/\S+)?$/.exec(text); return url ? `<a href="${escape(url)}" rel="noopener">${escape(name)}</a>` : escape(name); };
export const creditsPage = (csv, software) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<title>Credits - BLUE HOUR</title>
<link rel="icon" href="data:,">
<style>
:root{color-scheme:dark}
body{margin:0;background:#0b111c;color:#e9e4d8;font:400 clamp(16px,.4vw + 13px,20px)/1.5 "Segoe UI",system-ui,sans-serif}
main{max-width:46em;padding:clamp(28px,7vh,80px) clamp(18px,5vw,72px) clamp(40px,10vh,110px)}
h1{margin:0 0 .6em;font-size:clamp(34px,5vw,64px);line-height:1;font-weight:600}
h2{margin:2em 0 .6em;font-size:1.3em;font-weight:600}
ul{padding-left:1.1em}
li{margin-bottom:.5em;overflow-wrap:anywhere}
a{color:#ffc56e;text-underline-offset:.18em}
a:focus-visible{outline:2px solid #e9e4d8;outline-offset:.2em}
pre{white-space:pre-wrap;font:inherit;font-size:.8em;opacity:.8}
</style>
</head>
<body>
<main>
<h1>Credits</h1>
<p>BLUE HOUR is an original game. Its street follows the measures of Greene Street in New York. The shops, signs and people in it are made up.</p>
<h2>Works of others in the game</h2>
<ul>
${works(csv).map((w) => `<li><a href="${escape(w.source)}" rel="noopener">${escape(w.what)}</a> by ${escape(w.author)}, ${licence(w.licence)}${w.changes.size ? `. Changes: ${escape([...w.changes].join('; '))}` : ''}</li>`).join('\n') || '<li>None.</li>'}
</ul>
<h2>Software in the game</h2>
${software.map(([name, text]) => `<details><summary>${escape(name)}</summary><pre>${escape(text.trim())}</pre></details>`).join('\n')}
</main>
</body>
</html>
`;

/** For vite: the page in the finished game, and the same page while one builds the game. */
export function credits(root) {
  // A view of a builder has no node_modules of its own, they lie further up.
  const find = (file, dir = root) => (fs.existsSync(path.join(dir, file)) || path.dirname(dir) === dir ? path.join(dir, file) : find(file, path.dirname(dir)));
  const read = (file) => fs.readFileSync(find(file), 'utf8');
  const page = () => creditsPage(read('docs/ASSETS.csv'), [
    ['three.js', read('node_modules/three/LICENSE')],
    ['meshoptimizer', read('node_modules/meshoptimizer/LICENSE.md')],
    ['Basis Universal', 'Copyright 2019-2024 Binomial LLC. Licensed under the Apache License, Version 2.0: https://www.apache.org/licenses/LICENSE-2.0'],
  ]);
  return {
    name: 'bluehour-credits',
    applyToEnvironment: (environment) => environment.name === 'client',
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'credits.html', source: page() }); },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!/^\/credits\.html(\?|$)/.test(req.url ?? '')) return next();
        res.setHeader('content-type', 'text/html; charset=utf-8');
        res.end(page());
      });
    },
  };
}
