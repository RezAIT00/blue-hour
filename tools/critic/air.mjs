// A separate still after play, outside every game sample. Use the real G1
// input and fixed film lens, and alternate ABBA / BAAB as in S4's protocol.
import { git } from '../lib/view.mjs';
import { root } from './site.mjs';

export function airPose(revision) {
  const get=(file)=>git(root,['show',revision+':'+file]).trim();
  const camera=JSON.parse(get('art/fx/shots.json')).find((s)=>s.name==='skimG1');
  const replay=get('src/game/tools/film-g1.txt');
  if (!camera || !replay) throw new Error('G1 inputs or low lens missing');
  const t=(6.45-6.32)/.22;
  const at=98.6781+9.32*.22*(t-t**3+.5*t**4);
  return {camera:{...camera,space:'block',block:'canalGrand',at}, replay};
}

export async function airShare({camera,replay}) {
  const h=window.__bluehour,e=h.engine;
  h.bot(false);
  await h.load({seed:1,inputs:replay});
  await h.skip(5.95+1/120);
  e.shot=camera;
  await h.step(30);
  await e.chunks.settled();
  e.measureGpu(true);
  const timer=e.timer, end=timer.end.bind(timer),backend=e.renderer.backend;
  let pending;
  timer.end=()=>pending=end();
  const air=e.ctx.air, off=new Set(['fx']);
  const tracks=air.tracks.value.clone(), water=air.water.value.clone(), hole=air.cavity.value.clone();
  const rows=[], difference=[];
  const metres=e.ctx.courier.distance, at=e.clock.info.time;
  try {
    for(let n=0;n<28;n++) {
      let group=0;
      for(let k=0;k<4;k++) {
        const on=(k===0 || k===3)!==!!(n&1);
        e.without=on ? null:off;
        if(on) {
          air.tracks.value.copy(tracks);
          air.water.value.copy(water);
          air.cavity.value.copy(hole);
        } else {
          air.tracks.value.set(0,0);
          air.water.value.z=0;
          air.cavity.value.w=0;
        }
        pending=null;
        e.frame(0);
        await backend.timestampQueryPool?.pendingResolve;
        backend.resolveTimestamps();
        const elapsed=await pending;
        if(!Number.isFinite(elapsed?.delta) || elapsed.delta<=0) throw new Error('No full-frame GPU time');
        if(e.clock.info.time!==at || e.ctx.courier.distance!==metres || document.hidden || e.lost) throw new Error('Unstable pose');
        if(n>=4) {
          rows.push({group:n-4,on,ms:elapsed.delta,draws:e.drawCalls});
          group+=(on ? .5 : -.5)*elapsed.delta;
        }
      }
      if(n>=4) difference.push(group);
    }
  } finally {
    e.without=null;
    e.measureGpu(false);
    air.tracks.value.copy(tracks);
    air.water.value.copy(water);
    air.cavity.value.copy(hole);
  }
  const stats=(a)=>{
    const sorted=[...a].sort((a,b)=>a-b);
    return {n:a.length,p50:sorted[Math.ceil(a.length*.5)-1],p95:sorted[Math.ceil(a.length*.95)-1]};
  };
  return {metres,at,depth:air.ground.waterDepth,seed:1,
    on:stats(rows.filter((r)=>r.on).map((r)=>r.ms)), off:stats(rows.filter((r)=>!r.on).map((r)=>r.ms)),
    delta:stats(difference),difference,rows};
}
