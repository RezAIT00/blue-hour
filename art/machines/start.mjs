// The automatic .4k exchange in core keeps the original sharp chain.
// Author at full resolution. Base files are just shorter mip chains.
import fs from 'node:fs';
import {cutKtx2} from '../../src/core/tools/packing.mjs';
const root='public/machines/';
for(const [name,side] of [['pine_n',512],['lash_c',512]]){
  const first=root+name+'.ktx2', full=root+name+'.4k.ktx2';
  const master=fs.readFileSync(first);
  if(Math.max(master.readUInt32LE(20),master.readUInt32LE(24))<=side){
    if(!fs.existsSync(full))throw Error('Missing full texture '+full);
    continue;
  }
  const base=cutKtx2(master,side);
  if(!base)throw Error('Missing mip levels in '+name);
  // Pine already has a higher resolution authoring pass.
  if(name==='lash_c'||master.readUInt32LE(20)>1024)fs.writeFileSync(full,master);
  if(!fs.existsSync(full))throw Error('Missing full texture '+full);
  fs.writeFileSync(first,base);
  console.log(name,master.length,'to',base.length,'first. Sharp version',fs.statSync(full).size);
}
