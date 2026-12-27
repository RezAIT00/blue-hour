// Five native 9:16 cover trials. Source moments are from the game and the
// review reel. Keep her own inputs and pose, including the coast in frame 162.
// node tools/critic/portrait.mjs --main SHA --name sky
// node tools/critic/portrait.mjs --main SHA --name release --launch [--ultra]
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../lib/args.mjs';
import { openGame, verdict } from '../lib/browser.mjs';
import { git } from '../lib/view.mjs';
import { main, makeSite, named, queued, root, save, session } from './site.mjs';

const args=parseArgs(process.argv.slice(2),['launch','ultra']);
const quality=args.ultra?'ultra':'high';
const revision=main(args.main), site=await makeSite(revision);
const dir=named('film',args.name), at=f=>path.join(dir,args.launch?'covers':'',f);
if(args.launch&&JSON.parse(fs.readFileSync(path.join(dir,'film.json'),'utf8')).revision!==revision)
  throw Error('Portrait must use the film revision');
const source=git(root,['show',revision+':src/game/tools/film-g1.txt']).trim();
const width=1080,height=1920;
const moments=[10,12,14];
const set=args.launch?[
  {block:'canalGrand',night:0,frames:moments},
  {block:'broomeSpring',night:2,frames:[714]}
]:[
  {block:'canalGrand',night:0,frames:[12,162]},
  {block:'broomeSpring',night:2,frames:[714]},
  {block:'canalGrand',night:0,frames:[436,472],replay:source}
];
const names=args.launch?[...moments.map(i=>'launch-portrait-'+i),'crane-portrait-1059']:['f12','f162','f1059','wake-64','wake-100'];
const files=names.map(f=>f+(args.ultra?'-ultra':''));
if(files.some(v=>fs.existsSync(at(v+'.png'))))throw Error('Choose another name');
if(args._[0]!=='turn'){
  queued('turn','--main',revision,'--name',args.name,...(args.launch?['--launch']:[]),...(args.ultra?['--ultra']:[]));
  process.exit(0);
}
const saved=new Map();
const rows=await session(site,async({browser,url,missing})=>{
  const {page,info,problems}=await openGame(browser,url,{query:'q='+quality+'&harness&seed=1',width,height});
  if(info.quality!==quality||info.software||verdict(info,problems,'webgpu'))throw Error('Expected '+quality);
  const data=await page.evaluate(async set=>{
    const h=window.__bluehour,e=h.engine;
    const camera=e.slots.find(s=>s.key==='camera').module;
    const place=camera.render.bind(camera);
    const rows=[],aim=e.camera.position.clone();
    camera.render=(ctx,f)=>{
      place(ctx,f);
      const c=ctx.camera,p=ctx.interpolated.position;
      // Start with the portrait shoulder's horizontal offset. Keep her on
      // the right while advancing the lens and dropping under the pack.
      const left=Math.min(.95,Math.max(.56,(p.x-c.position.x)*.68));
      const back=3.03, height=.13, half=.667;
      const yaw=Math.atan2(left,back)-Math.atan(half*c.aspect*.194);
      c.position.set(p.x-left,p.y+height,p.z+back);
      aim.set(c.position.x+Math.sin(yaw),c.position.y+.35,c.position.z-Math.cos(yaw));
      c.up.set(0,1,0);
      c.lookAt(aim);
      c.fov=360*Math.atan(half)/Math.PI;
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
    };
    for(const {block,night,frames,replay} of set){
      h.bot(!replay);h.botSkill(1);
      await h.load({seed:1,forced:{block,night,rain:0},inputs:replay});
      let start=0;
      for(const frame of frames){
        await h.step(frame-start);
        const body=await h.capture('image/png',1,1/60);
        const res=await fetch('/__save/'+String(rows.length).padStart(6,'0')+'.png',{method:'POST',body});
        if(!res.ok)throw Error('Missing image');
        const {courier:c,courierVisual:bodyPose,run:r}=e.ctx;
        const lens=e.camera,point=lens.position.clone();
        const markers={};
        for(const [key,offset] of [['helmet',.14],['footLeft',-.12],['footRight',-.12],['pelvis',0]]){
          bodyPose.joint(key,point);point.y+=offset;point.project(lens);
          markers[key]=[(1+point.x)/2,(1-point.y)/2];
        }
        const fraction=Math.max(markers.footLeft[1],markers.footRight[1])-markers.helmet[1];
        rows.push({frame,block,night,seed:1,replay:!!replay,metres:c.distance,altitude:c.altitude,
          phase:r.phase,burning:c.burning,mode:c.mode,position:lens.position.toArray(),
          fov:lens.fov,markers,fraction,hash:h.stateHash(),inputs:h.inputLog()});
        start=frame+1;
      }
    }
    return rows;
  },set);
  if(missing.length||verdict(await page.evaluate(()=>window.__bluehour.info()),problems,'webgpu'))throw Error('Page error');
  return data;
},{port:0,deadline:150000,onSave:(name,bytes)=>{
  const i=parseInt(name,10);
  if(!files[i]||saved.has(i)||bytes.readUInt32BE(0)!==0x89504e47||bytes.readUInt32BE(16)!==width||
    bytes.readUInt32BE(20)!==height)throw Error('Expected native PNG');
  saved.set(i,bytes);
}});
if(rows.length!==files.length||saved.size!==files.length||rows.some(r=>r.phase!=='flying'))throw Error('Missing flight');
for(const [i,r] of rows.entries()){
  const name=files[i];
  save(at(name+'.json'),{revision,width,height,quality,...r});
  fs.writeFileSync(at(name+'.png'),saved.get(i),{flag:'wx'});
  console.log(name,r.burning?'on':'off',Math.round(r.fraction*100)+'%',r.markers.pelvis.map(n=>Math.round(100*n)));
}

