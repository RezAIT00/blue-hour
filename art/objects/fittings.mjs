// One shared turn for successive short inspection scripts. No parallel
// browsers. Never start a new look after the first half of the turn.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const [key,...parts]=process.argv.slice(2);
assert(/^[a-zA-Z0-9_-]+$/.test(key??''),'Supply a suffix for the look folders');
const tasks={
  tools:['tools-look'],
  claim:['claim-look'],
  address:['look','--pickups'],
  shops:['shop-check'],
  ride:['handover','--edges','--trace'],
  wet:['yard-look','dozen,yardMailMetre,yardMailEnd,yardLetters,yardVendor,yardBand,yardBark,mailWet'],
  cast:['look'],
  share:['share']
};
const start=Date.now();
for(const label of parts.length?parts:['tools','claim','address','shops']){
  if(Date.now()-start>87000){
    console.log('Turn nearly spent. Resume at',label);
    process.exitCode=1;break;
  }
  const [script,...flags]=tasks[label];
  try {
    const args=script==='share'?['src/core/tools/share.mjs','--as','S2']:
      ['art/objects/'+script+'.mjs',label+key,...flags];
    execFileSync(process.execPath,args,
      {windowsHide:true,stdio:'inherit'});
  }catch{
    console.log('Inspect',label,'in out/S2/'+label+key);
    process.exitCode=1;
  }
}
