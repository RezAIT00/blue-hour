// Run through gpu-turns from the project root. Reads RG16F XY of the High velocity
// attachment at two lamps and two face points on the moving crate. No image tracking or CPU
// matrix substitution on the measured side of this test.
import fs from 'node:fs';
import path from 'node:path';
import { launch, openGame, reportInfo, serve, verdict } from '../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../tools/lib/view.mjs';

const root=findRoot(import.meta.dirname), view=await openView(root,'S3','velocity');
const {server,url}=await serve(root,view.dir);
const browser=await launch({shaders:path.join(root,'out/tmp/shaders/S3')});
let code=1;
try{
  const {page,info,problems}=await openGame(browser,url,{width:1920,height:1080,
    query:new URLSearchParams({harness:'',q:'high',seed:1})});
  reportInfo(info);
  const spec=JSON.parse(fs.readFileSync('art/machines/shots.json','utf8')).filter(s=>['swing','trafficLight2','trafficLight40'].includes(s.name));
  const result=await page.evaluate(async shot=>{
    const h=window.__bluehour,e=h.engine,r=e.renderer;
    const {watchDraws}=await import('/src/core/three-inside.ts');
    h.addShots(shot);
    await h.shot('swing');
    const m=e.slots.find(s=>s.key==='machines').module.hazards.find(m=>m.kind==='hoist');
    const piece=e.ctx.pieces.find(p=>p.hazards.some(s=>s.kind==='hoist'));
    const spec=piece.hazards.find(s=>s.kind==='hoist');
    const pose=m.parts.map(()=>piece.entry.clone());
    const local=piece.entry.clone().makeTranslation(spec.x,e.ctx.street.roadHeight(spec.at)-piece.entry.elements[13],piece.startDistance-spec.at);
    const markers=[[-1.002,.746,.893],[1.002,-.717,.893],[-.37,.22,.848],[.393,-.27,.848]];
    function at(){
      m.pose(spec,e.renderInfo.time,pose);
      return markers.map(q=>e.camera.position.clone().set(...q).applyMatrix4(pose[0]).applyMatrix4(local)
        .applyMatrix4(piece.entry).project(e.camera));
    }
    let target;
    const done=watchDraws(r,(_o,_material,cam)=>{
      if(cam!==e.camera)return;
      const rt=r.getRenderTarget();
      if(rt?.textures?.[1]?.name==='velocity')target=rt;
    });
    const half=n=>{
      const exp=(n>>10)&31,frac=n&1023;
      return (n>>15?-1:1)*(exp===0?frac*2**-24:(1+frac/1024)*2**(exp-15));
    };
    let prev=at();
    const samples=[];
    const versions=[];
    e.slots.find(s=>s.key==='machines').ctx.world.traverseVisible(o=>{
      if(o.isInstancedMesh&&o.userData.stationary)versions.push({mesh:o,start:o.instanceMatrix.version});
    });
    h.perf(true);
    for(let i=0;i<36;i++){
      await h.step(1);
      if(!target)throw Error('Missing velocity attachment in the main pass');
      const now=at(),w=target.width,hgt=target.height;
      for(let j=0;j<now.length;j++){
        const p=now[j],a=prev[j];
        const x=Math.floor((1+p.x)*w/2),y=Math.floor((1-p.y)*hgt/2);
        const bytes=await r.readRenderTargetPixelsAsync(target,x,y,1,1,1);
        const data=new Uint16Array(bytes.buffer,bytes.byteOffset,4);
        const dx=(p.x-a.x)*w/2,dy=(p.y-a.y)*hgt/2;
        const vx=half(data[0])*w/2,vy=half(data[1])*hgt/2;
        samples.push({i,j,x,y,dx,dy,vx,vy,error:Math.hypot(vx-dx,vy-dy)});
      }
      prev=now;
    }
    const cpu=h.perf().modulesMs.machines;
    const stationary=versions.map(({mesh,start})=>({name:mesh.name,updates:mesh.instanceMatrix.version-start}));
    // Moving from a close-up of the signal to its approach used to drag the
    // parked van through the foreground. Check its doors after the cut.
    await h.shot('trafficLight2');
    await h.shot('trafficLight40');
    const rest=[];
    for(const frame of [1,2,3,4,5]) {
      await h.step(1);
      for(const [u,v] of [[1326,891],[1351,901],[1363,914],[1312,954]]) {
        const x=Math.floor(u*target.width/1920),y=Math.floor(v*target.height/1080);
        const bytes=await r.readRenderTargetPixelsAsync(target,x,y,1,1,1);
        const data=new Uint16Array(bytes.buffer,bytes.byteOffset,4);
        rest.push({frame,x,y,speed:Math.hypot(half(data[0])*target.width/2,half(data[1])*target.height/2)});
      }
    }
    done();
    return {width:target.width,height:target.height,cpu,samples,stationary,rest};
  },spec);
  const errors=result.samples.map(s=>s.error).sort((a,b)=>a-b);
  const average=result.samples.reduce((v,s)=>v+Math.hypot(s.dx,s.dy),0)/errors.length;
  const stats={head:view.head,width:result.width,height:result.height,readings:errors.length,cpuMs:result.cpu,averageSpeed:average,
    parkedBatches:result.stationary.length,parkedUpdates:result.stationary.reduce((sum,b)=>sum+b.updates,0),
    parkedPeak:Math.max(...result.rest.map(p=>p.speed)),
    median:errors[errors.length>>1],p95:errors[Math.floor(errors.length*.95)],max:errors.at(-1)};
  console.log(stats);
  fs.writeFileSync('out/S3/velocity-'+view.head.slice(0,7)+'.json',JSON.stringify({stats,...result},null,1));
  code=verdict(info,problems,'webgpu');
  if(!Number.isFinite(stats.max)||stats.max>.16||average<.1||stats.parkedUpdates>0||!(stats.parkedPeak<=.05))code=1;
}finally{
  await browser.close();
  await server.close();
}
process.exit(code);
