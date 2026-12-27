// One short GPU turn to bake new vertices, export and inspect the changes.
// Always launch through the machine-wide queue. No work runs concurrently.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const [key,shots,pairs]=process.argv.slice(2);
assert(/^[a-zA-Z0-9_-]+$/.test(key??''));
const root='art/objects/',started=Date.now();
const run=(exe,...args)=>execFileSync(exe,args,{windowsHide:true,stdio:'inherit'});
const node=(cmd,...args)=>run(process.execPath,root+cmd+'.mjs',...args);
if(process.argv.includes('--pages')){
  run('python',root+'pages.py');
  node('pack','yard');
}else if(process.argv.includes('--orm-only')){
  run('python',root+'pages.py');
  node('pack','yard','--orm-only');
}
node('yard','--raw');
run(process.env.BLENDER_EXE??'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe',
  '-b','--factory-startup','-t','6','--python-exit-code','1','--python',root+'occlude.py');
node('yard');
node('layout');
node('clearance');
node('audit');
if(shots && Date.now()-started<60000){
  node('yard-look',key,shots);
  if(pairs)node('pairs',key,pairs);
}
