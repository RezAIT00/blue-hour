// A consistent view of the pin and supporting ironwork on the same frontage.
import fs from 'node:fs';
import path from 'node:path';
import { launch, openGame, reportInfo, serve, verdict } from '../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../tools/lib/view.mjs';

const root=findRoot(import.meta.dirname), view=await openView(root,'S3','frames');
const {server,url}=await serve(root,view.dir);
const browser=await launch({shaders:path.join(root,'out/tmp/shaders/S3')});
let code=1;
try{
  const {page,info,problems}=await openGame(browser,url,{width:1920,height:1080,
    query:new URLSearchParams({harness:'',q:'high',seed:1})});
  reportInfo(info);
  const spec=JSON.parse(fs.readFileSync('art/machines/shots.json','utf8')).find(s=>s.name==='pin');
  const folder='out/S3/mounts-'+view.head.slice(0,7);
  fs.mkdirSync(folder,{recursive:true});
  for(const seed of [1,4,9]){
    const result=await page.evaluate(async ({spec,seed})=>{
      const h=window.__bluehour;
      h.addShots([spec]);
      await h.load({seed});
      await h.shot('pin');
      const piece=h.engine.ctx.pieces.find(p=>p.hazards.some(k=>k.kind==='hoist'));
      const model=piece.hazards.find(k=>k.kind==='hoist');
      const kind=['derrick','lattice','knee'][model.seed%3];
      const file=await h.capture('image/png');
      const reader=new FileReader();
      return new Promise(res=>{reader.onload=()=>res({kind,data:reader.result.split(',')[1],at:model.at});reader.readAsDataURL(file)});
    },{spec,seed});
    if(Math.abs(result.at-spec.at)>.3)throw Error('Move the pin camera to '+result.at);
    console.log(seed,result.kind,result.at);
    fs.writeFileSync(folder+'/'+result.kind+'.png',Buffer.from(result.data,'base64'));
  }
  code=verdict(info,problems,'webgpu');
}finally{
  await browser.close();
  await server.close();
}
process.exit(code);
