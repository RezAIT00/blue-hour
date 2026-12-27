// Under gpu-turns. Six pairs in the actual chase camera. Both pictures
// start at power and share a seed, distance, altitude, weather and clock.
// Only the second half-second differs. The release has time to run out.
// $Q node art/fx/burn.mjs pairs --q high --shuffle 134 --main <sha>
// Show blind.png to the reader before opening key.json.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { launch, openGame, serve, verdict, write } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
import { turnHolder } from '../../tools/lib/queue.mjs';
import { parseArgs } from '../../tools/lib/args.mjs';

if(!turnHolder()) throw Error('Use gpu-turns');
sharp.concurrency(1);
const args=parseArgs(process.argv.slice(2)), root=process.cwd();
if(args.main || args.base)process.env.BLUEHOUR_MAIN=args.main||args.base;
const out=path.resolve(root,'out/S4',args._[0]);
if(fs.existsSync(path.join(out,'key.json')))throw Error('Use a new directory');
const view=await openView(root,args.main?undefined:args.as??'S4','shoot');
const {server,url}=await serve(root,view.dir,{onSave:(name,bytes)=>write(path.join(out,name),bytes)});
const browser=await launch(),timer=setTimeout(()=>void browser.close(),Math.max(1,Math.min(135000,Number(process.env.S4_STOP??Infinity)-Date.now())));
const width=1920,height=1080;
const q=args.q??'high',backend=args.backend??'webgpu';
const seed=Number(args.shuffle??Date.now())>>>0;
let word=seed;
function shuffle(list){
  for(let i=list.length-1;i>0;i--){
    word=(Math.imul(word,1664525)+1013904223)>>>0;
    const j=Math.floor(word*(i+1)/4294967296);
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}
const order=shuffle([true,true,true,false,false,false]);
const takes=shuffle([0,1,2].flatMap(night=>[
  {night,frame:210,altitude:3.8,block:'broomeSpring',rain:night===1?1:0},
  {night,frame:384,altitude:0.48,block:'canalGrand',rain:night===1?0.4:0},
])).map((s,i)=>({...s,left:order[i]}));
try{
  const {page,problems}=await openGame(browser,url,{width,height,query:new URLSearchParams({harness:'',seed:'1',q,backend})});
  const rows=await page.evaluate(async takes=>{
    const h=window.__bluehour,e=h.engine,c=e.ctx,rows=[];
    h.bot(false);
    for(const [i,{night,rain,block,frame,altitude,left}] of takes.entries()){
      const row=[];
      for(const side of ['L','R']){
        const burn=side==='L'?left:!left;
        await h.load({seed:1,forced:{block,night,rain,mode:'fly',altitude}});
        await h.skip((frame-30)/60);
        e.force({mode:burn?'fly':'fall'});
        await h.step(29);
        const name=(i+1)+side+'.jpg';
        const shot=await h.capture('image/jpeg',0.981,1/60);
        const res=await fetch('/__save/'+name,{method:'POST',body:shot});
        if(!res.ok)throw Error(name);
        const p=e.camera.position.clone(),d=p.clone();
        const axes=['left','right'].map(side=>{
          c.courierVisual.nozzle(side,p,d);
          const exit=p.toArray(),direction=d.toArray();
          const at=m=>p.fromArray(exit).addScaledVector(d,m).project(e.camera).toArray().slice(0,2)
            .map((v,j)=>Math.round((1+(j?-v:v))*(j?540:960)));
          return {exit,direction,lip:at(0),tail:at(1.25)};
        });
        row.push({name,night,rain,block,frame,altitude,burn,time:e.clock.info.time,position:c.interpolated.position.toArray(),
          camera:e.camera.position.toArray(),thrust:c.courier.thrust,button:c.courier.burning,heat:c.air.nozzleHeat,axes});
      }
      rows.push(row);
    }
    return rows;
  },takes);
  const info=await page.evaluate(()=>window.__bluehour.info()),small=[];
  for(const [i,row] of rows.entries()){
    const [a,b]=row;
    if(a.position.some((v,j)=>Math.abs(v-b.position[j])>0.0001)||Math.abs(a.time-b.time)>0.0001)problems.push('pose '+i);
    const full=[];
    for(const [j,shot] of row.entries()){
      if(shot.button!==shot.burn || (shot.burn?shot.thrust<0.99:shot.thrust>0.01))problems.push('pressure '+shot.name);
      const input=path.join(out,shot.name);
      small.push({input:await sharp(input).resize(320,180).png().toBuffer(),left:j*324,top:i*184});
      full.push({input,left:j*width,top:0});
    }
    await sharp({create:{width:width*2,height,channels:3,background:'#151515'}})
      .composite(full).jpeg({quality:96}).toFile(path.join(out,'pair'+(i+1)+'.jpg'));
  }
  await sharp({create:{width:644,height:1100,channels:3,background:'#151515'}})
    .composite(small).png().toFile(path.join(out,'blind.png'));
  write(path.join(out,'key.json'),JSON.stringify({main:view.head,overlay:args.main?null:args.as??'S4',
    seed,q,backend,rows,problems,faults:info.faults},null,2));
  console.log(view.head,q,backend,out,problems,info.faults);
  if(verdict(info,problems,backend))process.exitCode=1;
}finally{clearTimeout(timer);await browser.close();await server.close();}
