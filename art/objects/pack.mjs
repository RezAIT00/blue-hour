// Run from the repo root after the bake. The small textures start with the title.
// Assets.largeVersion recognises .4k even when the replacement is only 2K.
import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';

function run(...args) {
  execFileSync(process.execPath, args, { stdio: 'inherit', windowsHide: true });
}
const name = process.argv[2] ?? 'hydrant';
const publicPath = 'public/objects';
if (name !== 'yard') for (const [source, tag] of [['art/objects', ''], ['out/S2', '-far']]) {
  const part = name + tag + '.glb';
  run('node_modules/@gltf-transform/cli/bin/cli.js', 'meshopt', source+'/'+part,
      publicPath+'/'+part, '--quantize-position', '16', '--quantize-texcoord', '15', '--quantize-normal', '12');
}
for (const [key, preset, size, rdo] of [['c','color-hero',2048,3], ['n','normal',2048,3], ['orm','orm',1024,2]]) {
  if (process.argv.includes('--orm-only') && key !== 'orm') continue;
  const base = name + '_' + key;
  const full = name === 'standpipe' ? size / 2 : size;
  for (const [tag, side] of [['',256], ['.4k',full]]) {
    run('tools/ktx.mjs','--preset',preset,'--rdo',String(rdo),'--size',String(side),
        '--out',publicPath+'/'+base+tag+'.ktx2','out/S2/'+base+'.png');
  }
}
for (const file of ['placements','solids']) copyFileSync('art/objects/'+file+'.json', 'src/world/objects/'+file+'.json');
