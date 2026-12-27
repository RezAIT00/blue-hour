// Reproduce the four high-contrast jet silhouettes in the 08:00 review.
// $Q node art/fx/heat.mjs air0 --main 0777fb6
// $Q node art/fx/heat.mjs air1 --base 0777fb6 --before air0
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { launch, openGame, serve, verdict, write } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
import { turnHolder } from '../../tools/lib/queue.mjs';
import { parseArgs } from '../../tools/lib/args.mjs';

if(!turnHolder()) throw Error('Use gpu-turns');
sharp.concurrency(1);
const root=process.cwd(), args=parseArgs(process.argv.slice(2));
const folder=name=>{
  if(!name||!/^[a-z0-9_-]+$/i.test(name))throw Error('Give this print a folder name');
  return path.resolve(root,'out/S4',name);
};
const out=folder(args._[0]), before=args.before && folder(args.before);
if(fs.existsSync(path.join(out,'shots.json')))throw Error('Use a new folder');
if(args.main||args.base)process.env.BLUEHOUR_MAIN=args.main??args.base;
const overlay=args.main ? undefined : 'S4', q=args.q??'high';
const view=await openView(root,overlay,'shoot');
const shots=[
  {id:12,frame:12,block:'canalGrand',night:0,tall:true,crop:[408,901,650,726]},
  {id:1059,frame:714,block:'broomeSpring',night:2,tall:true,crop:[392,925,688,780]},
  {id:326,frame:386,block:'broomeSpring',night:0,tall:false,crop:[1196,330,596,674]},
  {id:897,frame:627,block:'canalGrand',night:2,tall:false,crop:[766,338,586,666]},
];
const {server,url}=await serve(root,view.dir,{onSave:(file,data)=>write(path.join(out,file),data)});
const browser=await launch();
const timer=setTimeout(()=>void browser.close(),Math.max(1,Math.min(136000,Number(process.env.S4_STOP??Infinity)-Date.now())));
const rows=[];
try{
  for(const tall of [true,false]){
    const [width,height]=tall?[1080,1920]:[1920,1080];
    const {page,problems}=await openGame(browser,url,{width,height,
      query:new URLSearchParams({q,harness:'',seed:'1'})});
    const frames=await page.evaluate(async shots=>{
      const h=window.__bluehour,e=h.engine,rows=[];
      if(shots[0].tall){
        // The critic uses a lower lens than the game in portrait.
        // Match the cover rig in tools/critic/portrait.mjs at every tick.
        const camera=e.slots.find(s=>s.key==='camera').module;
        const place=camera.render.bind(camera), aim=e.camera.position.clone();
        camera.render=(ctx,f)=>{
          place(ctx,f);
          const lens=ctx.camera,p=ctx.interpolated.position;
          const lateral=Math.min(.95,Math.max(.56,(p.x-lens.position.x)*.68));
          const half=.667,back=3.03,turn=Math.atan2(lateral,back)-Math.atan(half*lens.aspect*.194);
          lens.position.set(p.x-lateral,p.y+.13,p.z+back);
          aim.set(lens.position.x+Math.sin(turn),lens.position.y+.35,lens.position.z-Math.cos(turn));
          lens.up.set(0,1,0);lens.lookAt(aim);
          lens.fov=360*Math.atan(half)/Math.PI;
          lens.updateProjectionMatrix();lens.updateMatrixWorld();
        };
      }
      for(const {id,frame,block,night} of shots){
        h.bot(true);h.botSkill(1);
        await h.load({seed:1,forced:{block,night,rain:0}});
        const n=id===1059?4:0;
        await h.step(frame-n);
        for(let offset=-n;offset<=n;offset++){
          await e.chunks.settled();
          const image=await h.capture('image/png',1,1/60);
          const file='f'+id+(offset?'_'+offset:'')+'.png';
          const response=await fetch('/__save/'+file,{method:'POST',body:image});
          if(!response.ok)throw Error('Missing '+file);
          rows.push({file,frame:frame+offset,id,offset,block,night,time:e.clock.info.time,
            fov:e.camera.fov,position:e.camera.position.toArray(),rotation:e.camera.quaternion.toArray(),
            burn:e.ctx.courier.burning,altitude:e.ctx.courier.altitude,thrust:e.ctx.courier.thrust,hash:h.stateHash()});
        }
      }
      return rows;
    },shots.filter(s=>s.tall===tall));
    const info=await page.evaluate(()=>window.__bluehour.info());
    if(verdict(info,problems,'webgpu'))throw Error(JSON.stringify({problems,faults:info.faults}));
    rows.push(...frames);
    await page.close();
    console.log(view.head.slice(0,7),q,frames.filter(f=>!f.offset).map(f=>[f.id,f.fov,f.altitude,f.thrust,f.hash]));
  }
  if(before){
    const other=JSON.parse(fs.readFileSync(path.join(before,'shots.json'),'utf8'));
    if(JSON.stringify(other.rows)!==JSON.stringify(rows))throw Error('Flight drift');
  }
  for(const {id,tall,crop:[left,top,width,height]} of shots){
    const tiles=[];
    const offsets=id===1059?[-4,-3,-2,-1,0,1,2,3,4]:[0];
    for(const offset of offsets){
      const file=rows.find(r=>r.id===id&&r.offset===offset).file;
      const focus=async dir=>sharp(path.join(dir,file)).extract({left,top,width,height}).png().toBuffer();
      const input=await focus(out);
      if(!offset && before){
        const a=await focus(before);
        const [w,h]=tall ? [1080,1920] : [1920,1080];
        await sharp({create:{width:2*w+4,height:h,channels:3,background:'#101010'}})
          .composite([before,out].map((dir,i)=>({input:path.join(dir,file),left:i*(w+4),top:0})))
          .jpeg({quality:98,chromaSubsampling:'4:4:4'}).toFile(path.join(out,'full'+id+'.jpg'));
        await sharp({create:{width:width*2+4,height,channels:3,background:'#101010'}})
          .composite([{input:a,left:0,top:0},{input,left:width+4,top:0}]).png().toFile(path.join(out,'pair'+id+'.png'));
      }
      if(id===1059){
        const i=offset+4;
        tiles.push({input:await sharp(input).extract({left:362,top:180,width:310,height:430}).png().toBuffer(),
          left:i%3*312,top:Math.floor(i/3)*432});
        if(offset)write(path.join(out,file),input);
      }
    }
    if(tiles.length)await sharp({create:{width:934,height:1294,channels:3,background:'#121212'}})
      .composite(tiles).png().toFile(path.join(out,'sign.png'));
  }
  write(path.join(out,'shots.json'),JSON.stringify({main:view.head,overlay,q,rows},null,2));
}finally{
  clearTimeout(timer);
  await browser.close();
  await server.close();
}
