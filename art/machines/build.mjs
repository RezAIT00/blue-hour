// node art/machines/build.mjs
import { Builder, signs } from './geometry.mjs';
import { distant, supports } from './rig.mjs';
import { signal,distantSignal } from './signal.mjs';
import { scaffold,distantLedger } from './staging.mjs';

const g = new Builder();
const iron = 0x303941, zinc = 0x9eacb3, amber = 0xed8d24;
import { cradle, toeBoard } from './basket.mjs';
import { skin, line } from './coach.mjs';
distant(g);
supports(g);

function cleaningStage(g) {
  const b = 'stage_steel', f = 'stage_emitter';
  g.box(b,iron,[0,-0.604,0],[5.2,0.192,1]);
  for (const d of signs)for(let i=0;i<6;i++){
    const sag=i===(d>0?2:4)?.15:.046;
    skin(g,'stage_webbing',0x406d7b,line(4,v=>line(6,u=>[
      -2.16+(i+u)*.72,-.478+1.108*v-sag*v*Math.sin(u*Math.PI),d*(.4+.016*Math.sin(u*Math.PI)),
    ])),d<0,(p,n,c,uv)=>{
      c.multiplyScalar((.73+.24*uv[0])*(1-.41*uv[1]));
      uv[0]*=8;uv[1]*=12;
    });
  }
  for (const s of signs) {
    g.box(b,0x747a7c,[s*2.501,0.009,0],[0.198,1.382,0.96]);
    g.box(b,amber,[s*2.357,0.446,0],[0.369,0.501,0.624]);
    g.rod(b,iron,[s*2.357,0.448,-0.354],[s*2.357,0.448,0.354],0.165,12);
    for (const y of [-0.637,-0.462,0.078,0.66]) {
      g.box(b,y<0 ? amber : zinc,[0,y,s*0.474],[5.19,0.08,0.056]);
    }
    for (let i=-3; i<=3; i++) g.box(b,zinc,[i*0.72,0.048,s*0.473],[0.05,1.205,0.054]);
    for (const j of signs) {
      g.rail(b,zinc,[j*0.022,-0.442,0.471*s],[j*2.16,0.634,0.471*s],0.043,0.044);
    }
  }
  toeBoard(g,b,f,true);
}
import { distantElevator, elevator, lorry } from './truck.mjs';
import { carrier, fan } from './carrier.mjs';
function truck(){
  const freight=new Builder();
  // Nodes on the fine and far versions use the same scene transform.
  for(const [name,record] of g.records){
    const [part,material]=name.split('_');
    if(part==='rag'){
      freight.records.set(name,record);
      g.records.delete(name);
      continue;
    }
    if(part!=='head' && part!=='ledger') continue;
    freight.records.set((part==='head'?'beacon':'sleeve')+'_'+material,record);
    g.records.delete(name);
  }
  distantSignal(freight);
  distantLedger(freight);
  distantElevator(freight);
  elevator(freight);
  lorry(freight,true);
  lorry(freight,false);
  carrier(freight,true);
  carrier(freight,false);
  fan(freight);
  cleaningStage(freight);
  cradle(freight);
  return freight.save('public/machines/freight.glb');
}

scaffold(g);
signal(g);
await truck();
await g.save('public/machines/works.glb');
