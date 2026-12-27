// node art/machines/park.mjs builds and checks the whole fixed vehicle handoff.
// A full vehicle plus the bumper clearances must fit in a surveyed bay.
import { bodies,shapes } from './cars.mjs';
import fs from 'node:fs';
import { vanShapes } from './van.mjs';
import {cover,spec as drape} from './drape.mjs';
const solids={...vanShapes,...shapes,...await cover()};
const specs={covered:drape,panelVan:{half:2.722,axle:.816},...Object.fromEntries(bodies.map(o=>[o.name,o]))};
const profile=x=>-.09*(x/4.2)**2;
const slots=[];
// Keep O3's match-shot clearances to 110. Mirrored on the second block.
// V service body, S saloon, C hatch, D drape and E short estate.
// Surveyed distances in metres. Keep shop doors and a few full spaces free.
// Word order is the order of the kerb, including the long approach to the crossing.
const bays=[
  [ 1,19,31,'V24','S21.7 E27.82'],
  [ 1,36,60,'D38.22 S43.398','V40.16 C46.99 S56.28'],
  [ 1,64,86,'E67.82 C73.203 D83.147','E68.86 V80.39'],
  [ 1,110,134,'S113.22 E126.04 C131.72','C117.44 S129.28'],
  [-1,10,34,'E13 D19.901 C25 S30.978','V14.42 S29.47'],
  [-1,40,72,'E46 V52.532 C62.37 S69.54','E43.52 D50.91 C57.73 S67.75'],
  [-1,76,90,'E78.91 V85.94','E78.63 V84.36'],
  [-1,110,134,'C113.64','C113.04 S120.17 E127.98'],
];
const kind={E:'estate',D:'covered',V:'panelVan',S:'saloon',C:'compact'};
let seed=56344;
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
for(const [block,mirror] of [['canalGrand',1],['broomeSpring',-1]]){
  const last={};
  for(const [kerb,lo,hi,first,second] of bays){
    const side=kerb*mirror;
    for(const mark of (mirror>0?first:second).split(' ')){
      const body=kind[mark[0]],at=Number(mark.slice(1)),spec=specs[body];
      if(at-spec.half<lo||at+spec.half>hi)throw Error('Outside bay '+mark);
      if(last[side]===body)throw Error('Repeated profile '+mark);
      last[side]=body;
      const name=body+(side<0?'Left':'');
      const x=side*3.05,y=(profile(x-spec.axle)+profile(x+spec.axle))/2;
      const yaw=at===24?0:(side<0?.042:.026)*(rand()-.5);
      const roll=Math.atan(-.18*x/(4.2**2))-(body==='panelVan'?Math.atan(-.18*3.05/(4.2**2)):0);
      slots.push({name,block,x,y,at,yaw:Number(yaw.toFixed(5)),roll,body});
    }
  }
}
// Colour families in kerb order. Repeat neither a family nor a silhouette
// in any four, including where the two surveyed blocks wrap around.
const tints={W:0xf4f4ed,B:0x26282b,S:0xabb1b4,G:0x606268,R:0x773b3c,A:0x344a64};
const next={},used=new Set();
slots.sort((a,b)=>b.block.localeCompare(a.block)||a.at-b.at);
for(const kerb of [-1,1]){
  const tones=kerb>0?'WBSRGWSARGWBSAGWBSRA':'GSABRSWAGBRSWGBASWBR';
  const row=slots.filter(p=>p.x*kerb>0);
  if(tones.length!==row.length)throw Error('Missing tone');
  for(const [i,item] of row.entries()){
    for(let j=1;j<=3;j++){
      const k=(i+j)%row.length;
      if(tones[i]===tones[k]||item.body===row[k].body) throw Error('Repeated colour or body '+item.at+' '+row[k].at);
    }
    const c=tints[tones[i]];
    next[item.body]=(next[item.body]??0)+1;
    let enamel=c;
    do {
      const value=.888+rand()*.183;
      const chan=shift=>Math.min(255,Math.round(((c>>shift)&255)*value+rand()*6));
      enamel=(chan(16)<<16)+(chan(8)<<8)+chan(0);
    } while(used.has(item.body+enamel));
    if(item.body==='panelVan'&&item.at===24)enamel=0xffffff;
    item.enamel=enamel;
    item.running=false;
    used.add(item.body+enamel);
  }
}
// A single delivery on the second block keeps the doors in its own bay.
const unloading=slots.find(p=>p.block==='broomeSpring'&&p.x>0&&p.at===14.42);
if(!unloading || unloading.body!=='panelVan'||unloading.at-3.48<10)throw Error('Delivery bay');
unloading.name=unloading.body='delivery';
for(const folder of process.argv.includes('--stage')?['out/S3']:['art/machines','src/world/machines']) {
  fs.writeFileSync(folder+'/placements.json','[\n'+slots.map(s=>'  '+JSON.stringify(s)).join(',\n')+'\n]\n');
  fs.writeFileSync(folder+'/solids.json','{\n'+Object.entries(solids).map(([k,v])=>'  "'+k+'": [\n'+
    v.map(s=>'    '+JSON.stringify(s)).join(',\n')+'\n  ]').join(',\n')+'\n}\n');
}
console.log('Fixed vehicles',next);
