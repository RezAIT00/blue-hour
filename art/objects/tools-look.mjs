// S2, queued. The first nine views stage one helper on the flight line.
// The last section uses the game planner and plays through a real origin shift.
import fs from 'node:fs';
import sharp from 'sharp';
import {launch,openGame,serve,verdict} from '../../tools/lib/browser.mjs';
import {openView} from '../../tools/lib/view.mjs';
const root=process.cwd(),key=process.argv[2];
if(!/^[a-zA-Z0-9_-]+$/.test(key??''))throw Error('Give a new folder name');
const out='out/S2/'+key;
fs.mkdirSync(out,{recursive:true});
const view=await openView(root,'S2','tools');
const {server,url}=await serve(root,view.dir,{onSave(name,bytes){
  if(!/^[a-zA-Z0-9]+\.png$/.test(name))throw Error(name);
  fs.writeFileSync(out+'/'+name,bytes);
}});
const browser=await launch();
try{
  const {page,info,problems}=await openGame(browser,url,{width:1600,height:900,
    query:new URLSearchParams({harness:'',q:'high',seed:'14'})});
  const result=await page.evaluate(async()=>{
    const h=window.__bluehour,e=h.engine;
    h.isolate(['objects','street']);
    const rows=[];
    async function save(name){
      const body=await h.capture('image/png');
      const res=await fetch('/__save/'+name+'.png',{method:'POST',body});
      if(!res.ok)throw Error(await res.text());
    }
    for(const [kind,object] of [['coil','spool'],['longExposure','shutter'],['secondSkin','cape']])
      for(const [d,shift,tag] of [[1,0,''],[10,0,''],[30,0,''],
        ...(kind==='secondSkin'?[[30,-.38,'A'],[30,.38,'B']]:[])]){
        // Cross the bright window return with both sleeves in turn.
        const name=kind+d+tag,y=3.83,at=91.43;
        h.addShots([{name,space:'block',block:'canalGrand',at,position:[-.14*d+shift,y+.071*d,-d],
          target:[0,y,0],focalLengthMm:32,time:1.16}]);
        await h.shot(name);
        const pieces=e.ctx.pieces, block=pieces.find(p=>p.block==='canalGrand');
        for(const p of pieces)for(const item of [...p.tokens,...p.helpers])item.taken=true;
        await h.step(1);
        const helper={kind,id:0,at:at+block.startDistance,y,taken:false};
        block.helpers.push(helper);
        await h.step(7);
        await save(name);
        const mesh=e.scene.getObjectByName('objects.helper.'+object);
        if(mesh.count!==1)throw Error('expected a single tool');
        const film=e.scene.getObjectByName('objects.helper.film');
        if(film.visible!==(kind==='secondSkin'))throw Error('rain film mismatch');
        rows.push({name,tris:(mesh.geometry.attributes.position.count+film.count*film.geometry.attributes.position.count)/3});
        helper.taken=true;
        await h.step(1);
        if(mesh.visible||film.visible)throw Error('helper still visible after taken');
        if(kind==='secondSkin'&&d===30){
          await h.step(12); // Let the temporal filter lose the collected cape.
          await save(name+'Empty');
        }
      }
    h.isolate(null);
    h.bot(true);
    h.botSkill(1);
    await h.load({seed:14});
    h.perf(true);
    let shifted=false;
    for(let j=0;j<35;j++){
      await h.skip(1.75);
      await h.step(3);
      const {interpolated,originOffset}=e.ctx;
      const pool=e.scene.getObjectByName('moving street objects');
      const tag=e.scene.getObjectByName('objects.token.brass');

      if(Math.abs(pool.matrixWorld.elements[14])>.01)throw Error('Shift applied twice');
      if(Math.abs(originOffset.z)>300&&tag.count>0&&!shifted) {
        await h.step(22);
        await save('shift');
        rows.push({at:interpolated.distance,z:interpolated.position.z,origin:originOffset.z,
          parentZ:pool.matrixWorld.elements[14],firstZ:tag.instanceMatrix.array[14],tags:tag.count});
        shifted=true;
      }
    }
    if(!shifted)throw Error('No observed shift in seed 14');
    const timer=e.slots.find(s=>s.key==='objects').cpuMs;
    rows.push({meanMs:timer.mean(),p95Ms:timer.percentile(.95),maxMs:timer.percentile(1),frames:timer.count});
    return rows;
  });
  console.log(view.head,result);
  fs.writeFileSync(out+'/evidence.json',JSON.stringify({head:view.head,result},null,2));
  process.exitCode=verdict(info,problems,'webgpu');
}finally{
  await browser.close();
  await server.close();
}
for(const [file,width,height,views] of [['detail',862,878,[1,10]],['far',366,222,[10,30]]]){
  const sheet=[];
  for(const [row,d] of views.entries())for(const [col,key] of ['coil','longExposure','secondSkin'].entries()){
    const input=await sharp(out+'/'+key+d+'.png')
      .extract({left:(1600-width)/2,top:(900-height)/2,width,height}).png().toBuffer();
    sheet.push({input,left:col*width,top:row*height});
  }
  await sharp({create:{width:width*3,height:height*2,channels:3,background:'#151515'}})
    .composite(sheet).png().toFile(out+'/'+file+'.png');
}
// The exact centre 342 x 192 pixels of the 30 m view at full resolution.
const strip=[];
for(const [col,tag] of ['A','','B'].entries())for(const [row,end] of ['','Empty'].entries()){
  const input=await sharp(out+'/secondSkin30'+tag+end+'.png')
    .extract({left:629,top:354,width:342,height:192}).png().toBuffer();
  strip.push({input,left:col*342,top:row*192});
}
await sharp({create:{width:1026,height:384,channels:3,background:'#151515'}})
  .composite(strip).png().toFile(out+'/sleeves.png');
