// The sheet of all of them into public/people. O4. node art/people/pack.mjs
import { spawn } from 'node:child_process';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../..'), run = (preset, kind, ...more) => new Promise((done, fail) => spawn('node', ['tools/ktx.mjs', '--preset', preset, '--out', `public/people/cast_${kind}.ktx2`, ...more, `out/O4/people/atlas_${kind}.png`], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], windowsHide: true }).on('exit', (c) => (c ? fail(new Error(kind)) : done())));
await Promise.all([run('color-far', 'c'), run('normal', 'n', '--rdo', '3'), run('color-far', 'orm', '--size', '1536')].map((p) => p));
