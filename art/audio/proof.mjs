// G4 CPU evidence. Run with BLUEHOUR_MAIN set to the same commit as live.mjs --proof.
// Muted Chromium measures contact timing separately. Nothing here starts a browser.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { git, mainHead } from '../../tools/lib/view.mjs';
import { newFrame, readFrame } from '../../src/audio/frame.ts';
import { Mixer } from '../../src/audio/mixer.ts';

const start=performance.now(), root=process.cwd();
assert(process.env.BLUEHOUR_MAIN,'Specify BLUEHOUR_MAIN=<full release commit>');
const head=mainHead(root), folder='out/S1/G4/'+head;
mkdirSync(folder,{recursive:true});
function pinned() {
  const paths=['src/audio','src/contracts','art/audio'];
  assert(!git(root,['diff','--name-only',head,'--',...paths]).trim(),'Sound source differs from '+head);
  assert(!git(root,['ls-files','--others','--exclude-standard','--',...paths]).trim(),'Uncommitted sound files');
}
pinned();
// One declaration per event in the shared interface. A new name must
// also appear either in the audio event listener or in the structural tests.
const contract=git(root,['show',head+':src/contracts/index.ts']);
const body=contract.match(/export interface GameEvents\s*{([\s\S]+?)\n}/)[1];
const declared=Array.from(body.matchAll(/^\s*(\w+)\s*:/gm),m=>m[1]);
const source=git(root,['show',head+':src/audio/index.ts']);
const list=source.match(/export const audioEvents\s*=\s*\[([\s\S]+?)\]/)[1];
const wired=Array.from(list.matchAll(/['"](\w+)['"]/g),m=>m[1]);
const position={x:1,y:2,z:-4}, normal={x:0,y:1,z:0}, surface='puddle';
const entries={
  runStarted:{seed:1},
  burnStarted:{position},burnEnded:{position},tookOff:{position,surface},
  landed:{position,surface,force:.82},
  footContact:{foot:'left',position,normal,surface,force:.76},footLift:{foot:'left',position},
  hazardAhead:{hazard:9,kind:'hoist',position,inSeconds:1.5},
  nearMiss:{hazard:11,kind:'drone',position,missedBy:.09},
  hit:{hazard:11,kind:'drone',part:'helmet',position,normal,speed:14,surface:'steel',forgiven:true},
  touched:{part:'helmet',position,normal,surface,speed:7},
  lifted:{hazard:2,position},broke:{what:'glass',hazard:2,position,velocity:normal},
  parcelThrown:{from:position,to:{x:-6,y:2,z:0},delivery:3,seconds:.42},
  delivered:{delivery:3,position,streak:2},deliveryMissed:{delivery:3,position},
  tokenTaken:{position,token:31,streak:12},helperTaken:{helper:'coil',position},
  helperEnded:{helper:'coil'},jobDone:{job:'hatch'},
  runOver:{distance:841,score:17,tokens:14,deliveries:2,best:true},
  qualityRequested:{quality:'high'},menu:{sound:'press'},
};
const structural=['originShifted','pieceEntered','runReset'];
assert.deepEqual([...Object.keys(entries),...structural].sort(),declared.sort());
assert.deepEqual(Object.keys(entries).sort(),wired.sort());
const sr=48000;
function print(event, controls={}, pose={}) {
  const s={...newFrame(),time:.5,flying:true,speed:14,altitude:1.5,...pose};
  const m=new Mixer(sr,s);
  m.controls({all:1,effects:1,music:0,paused:false,hidden:false,...controls},true);
  m.frame(s);
  const n=sr/4, left=new Float32Array(n),right=new Float32Array(n);
  for(let j=0;j<n;j+=128) {
    if(j===4096 && event) {
      if(event.type==='runReset') m.reset(event.data.seed,true);
      else m.event(event);
    }
    m.process(left,right,j,Math.min(n-j,128));
  }
  return [left,right];
}
function response(a,b) {
  let max=0, at=-1;
  for (let i=4096;i<a[0].length;i++) {
    const gap=Math.max(Math.abs(a[0][i]-b[0][i]),Math.abs(a[1][i]-b[1][i]));
    max=Math.max(max,gap);
    if(gap>.001&&at<0) at=i-4096;
  }
  return {peakDelta:max,onsetMs:at<0?null:1000*at/sr};
}
const controls={}, base=print(null), rows=[];
function check(type,data,variant) {
  const result=response(print({type,data}),base);
  assert(result.peakDelta>.001 && result.onsetMs!==null,'No response '+type);
  if(type==='landed'||type==='footContact') assert(result.onsetMs<20);
  rows.push({type,variant,...result});
}
for(const [type,data] of Object.entries(entries)) check(type,data);
for(const sound of ['move','back','buy','refused','shutter']) check('menu',{sound},sound);
for(const helper of ['longExposure','secondSkin']) {
  check('helperTaken',{position,helper},helper);
  check('helperEnded',{helper},helper);
}
for(const what of ['crate','sign','drone','cardboard']) check('broke',{...entries.broke,what},what);
for(const kind of ['gondola','scaffoldPole','tailLift','drone','trafficLight','hangingSign','awning','steam','pigeons'])
  check('hazardAhead',{...entries.hazardAhead,kind},kind);
// No invented chime at a coordinate change, reset or chunk boundary.
// The street itself changes at a crossing. Test two identical world
// positions with the origin moved, then move to the crossing.
const block={fronts:{left:-7.62,right:7.62}}, crossing={fronts:{left:-10,right:10}};
function listen(distance,shift) {
  const state=newFrame();
  const location={x:0,y:3,z:shift-distance};
  const ctx={courier:{...state,position:location,speed:14,altitude:3,spool:1,thrust:1,burning:true},
    interpolated:{position:location,distance},pieces:[{startDistance:0,length:40,block:'canalGrand'},
      {startDistance:40,length:16,crossing:'grand'}],
    run:{phase:'flying',night:0,turbine:0,rain:0},air:{downwash:{strength:0},wind:{x:0,z:0}},
    light:{rain:0,wetness:.6},layout:{blocks:{canalGrand:block},crossings:{grand:crossing}}};
  readFrame(state,ctx,.5);
  return state;
}
const dry=listen(15,0), moved=listen(15,400), open=listen(48,0);
assert.deepEqual(dry,moved);
const canyon=print(null,controls,dry);
assert.deepEqual(canyon,print(null,controls,moved));
const crossingDelta=response(canyon,print(null,controls,open));
assert(open.open===1 && dry.open===0 && crossingDelta.peakDelta>.001);
const reset=print({type:'runReset',data:{seed:1}},controls,dry);
assert(reset.every(ch=>ch.subarray(6000).every(x=>x===0)));
const acoustic={originShifted:'identical',runReset:'silent pending first frame',pieceEntered:crossingDelta};
const summary={head,declared:declared.length,wired:wired.length,rows,acoustic};
const build=spawnSync(process.execPath,['art/audio/verify.mjs','--meter','--proof'],{
  stdio:'inherit',windowsHide:true,env:{...process.env,BLUEHOUR_MAIN:head,RAYON_NUM_THREADS:'1',UV_THREADPOOL_SIZE:'1'}});
assert.equal(build.status,0);
pinned();
summary.verify=JSON.parse(readFileSync(folder+'/verify.json'));
summary.seconds=(performance.now()-start)/1000;
writeFileSync(folder+'/events.json',JSON.stringify(summary,null,2));
console.log(head,summary.declared,'events accounted for,',summary.wired,'wired cues,',rows.length,'responses checked,',summary.seconds.toFixed(2),'s');
console.log('Peak under overload',summary.verify.stressPeak,'dBTP');
console.log('Browser evidence',existsSync(folder+'/live.json') ? folder+'/live.json':'not captured yet');
