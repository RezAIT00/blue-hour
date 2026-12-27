// Use only through the GPU queue. Allows a subset per turn.
// node art/objects/yard-look.mjs east01 cart,bicycle,cardboard
import fs from 'node:fs';
import {launch, openGame, serve, verdict} from '../../tools/lib/browser.mjs';
import {openView} from '../../tools/lib/view.mjs';
const root=process.cwd(), key=process.argv[2], filter=process.argv[3]?.split(',');
if(!/^[a-zA-Z0-9_-]+$/.test(key??''))throw Error('Give a new look name');
const out='out/S2/'+key;
fs.mkdirSync(out,{recursive:true});
const view=await openView(root,'S2','street');
const {server,url}=await serve(root,view.dir,{onSave(name,bytes) {
  if (!/^[a-zA-Z0-9]+\.png$/.test(name))throw Error(name);
  fs.writeFileSync(out+'/'+name,bytes);
}});
const browser=await launch();
try {
  const {page,info,problems}=await openGame(browser,url,{width:1440,height:900,
    query:new URLSearchParams({harness:'',q:'high',seed:'1'})});
  const list=JSON.parse(fs.readFileSync('art/objects/shots.json','utf8'))
    .filter(s=>filter?filter.includes(s.name)||filter.includes('dozen')&&s.name.startsWith('close'):s.name.startsWith('yard'));
  if(filter?.includes('dozen')&&list.filter(s=>s.name.startsWith('close')).length!==12)throw Error('Rebuild the shot list');
  if(!list.length)throw Error('Shot list empty');
  await page.evaluate(s=>{const h=window.__bluehour;h.addShots(s);h.isolate(['objects','street']);},list);
  console.log(view.head,info.backend);
  const counts=[];
  for(const {name} of list) {
    // The match is last in shots.json. Use its original lens, people and cars.
    if(name==='mailWet')await page.setViewportSize({width:1920,height:1080});
    const result=await page.evaluate(async name=>{
      const h=window.__bluehour;
      if(name==='mailWet'){ h.isolate(null); h.engine.resize(); }
      await h.shot(name);
      await h.streamed();
      if(name!=='mailWet')await h.step(7);
      const {watchDraws}=await import('/src/core/three-inside.ts');
      const e=h.engine, root=e.slots.find(s=>s.key==='objects').ctx.world;
      const eye=e.camera.position.clone().setFromMatrixPosition(e.camera.matrixWorld),at=eye.clone();
      let triangles=0,draws=0;
      const stop=watchDraws(e.renderer,(object,_,camera,pass,tris)=>{
        if(camera!==e.camera&&(!camera.isPerspectiveCamera||
          at.setFromMatrixPosition(camera.matrixWorld).distanceTo(eye)>.05))return;
        for(let p=object;p;p=p.parent)if(p===root){draws++;triangles+=tris;break;}
      });
      const body=await h.capture('image/png');
      stop();
      const res=await fetch('/__save/'+name+'.png',{method:'POST',body});
      if(!res.ok)throw Error(await res.text());
      const scene=h.engine.scene;
      const nodes=[],uploads=[];
      scene.traverseVisible(o=>{
        if(o.name.startsWith('objects.')&&o.isInstancedMesh&&o.instanceMatrix.usage===35044) {
          if(!o.boundingSphere||!Number.isFinite(o.boundingSphere.radius))throw Error(o.name+' has no bounds');
          nodes.push(o);uploads.push(o.instanceMatrix.version);
        }
      });
      await h.step(2);
      if(nodes.some((n,i)=>n.instanceMatrix.version!==uploads[i]))throw Error('Fixed meshes uploaded twice');
      return {name,draws,triangles};
    },name);
    counts.push(result);
    console.log(result);
  }
  fs.writeFileSync(out+'/counts.json',JSON.stringify({head:view.head,counts},null,2));
  // O1 and S5 see the west tree in the stock chase camera. Keep the same
  // scene, input seed and lens so the edge against the sky is comparable.
  if(list.some(s=>s.name==='yardTree')) {
    await page.setViewportSize({width:1920,height:1080});
    const stats=await page.evaluate(async()=>{
      const h=window.__bluehour;
      h.isolate(null);
      h.engine.resize();
      await h.shot('chase');
      await h.streamed();
      const body=await h.capture('image/png');
      const response=await fetch('/__save/chase.png',{method:'POST',body});
      if(!response.ok)throw Error(await response.text());
      const cpu=h.engine.slots.find(s=>s.key==='objects').cpuMs;
      return {drawnFrames:cpu.count,meanMs:cpu.mean(),p95Ms:cpu.percentile(.95)};
    });
    console.log('Objects module CPU for the inspection',stats);
    fs.writeFileSync(out+'/timing.json',JSON.stringify({head:view.head,...stats},null,2));
  }
  process.exitCode=verdict(info,problems,'webgpu');
} finally {
  await browser.close();
  await server.close();
}
