// Stage the real token on the flight line. Only the token list in this test
// page changes. All of the meshes, animation and lighting come from the game.
import fs from 'node:fs';
import sharp from 'sharp';
import { launch, openGame, serve, verdict } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
const root=process.cwd(),key=process.argv[2];
if (!/^[a-zA-Z0-9_-]+$/.test(key??'')) throw Error('Give a new look name');
const out='out/S2/'+key;
fs.mkdirSync(out,{recursive:true});
const view=await openView(root,'S2','claim');
const {server,url}=await serve(root,view.dir,{onSave(name,bytes) {
  if (!/^[a-zA-Z0-9]+\.png$/.test(name)) throw Error(name);
  fs.writeFileSync(out+'/'+name,bytes);
}});
const browser=await launch();
try {
  const {page,info,problems}=await openGame(browser,url,{width:1600,height:900,
    query:new URLSearchParams({harness:'',q:'high',seed:'1'})});
  const metrics=await page.evaluate(async()=>{
    const h=window.__bluehour;
    h.isolate(['objects','street']);
    const sightings=[];
    const locations=[['house',96.65,6.05,-.31],['shop',75.6,2.66,-.31],['lamp',92.45,3,.018]];
    for (const [kind,at,y,offset] of locations) for (const d of [20,8,2]) {
      const name=kind+d;
      const phase=kind==='lamp'?.13:-.43;
      const t=((at-60)*.6+phase+Math.PI*8)%(2*Math.PI)/1.8+.15;
      h.addShots([{name,space:'block',block:'canalGrand',at,position:[offset*d,y,-Math.sqrt(1-offset**2)*d],
        target:[0,y,0],focalLengthMm:32,time:t-.15}]);
      await h.shot(name);
      await h.streamed();
      const pieces=h.engine.ctx.pieces;
      for (const p of pieces) for (const token of p.tokens) token.taken=true;
      await h.step(1);
      const block=pieces.find(p=>p.block==='canalGrand');
      if (!block) throw Error('no block');
      const ev={id:1,at:at+block.startDistance,y,taken:false};
      block.tokens.push(ev);
      await h.step(8);
      await save(name);
      const tag=h.engine.scene.getObjectByName('objects.token.brass');
      sightings.push({name,at,run:ev.at,instances:tag?.count,triangles:tag?.geometry.index.count/3});
      if (tag?.count!==1) throw Error('Expected one token');
      if (d===2 && kind==='lamp') {
        await h.step(12);
        await save('turn');
        // Turn the lens, not the brass. See the reverse from beyond it.
        const name='reverse';
        h.addShots([{name,space:'block',block:'canalGrand',at,position:[.17,y+.037,1.12],target:[0,y,0],focalLengthMm:36,time:t-.15}]);
        await h.shot(name);
        for(const piece of h.engine.ctx.pieces)for(const token of piece.tokens)token.taken=true;
        await h.step(1);
        const reverse=h.engine.ctx.pieces.find(p=>p.block==='canalGrand');
        reverse.tokens.push({...ev,at:at+reverse.startDistance,taken:false});
        await h.step(8);
        await save(name);
      }
    }
    async function save(name) {
      const body=await h.capture('image/png');
      const result=await fetch('/__save/'+name+'.png',{method:'POST',body});
      if(!result.ok) throw Error(await result.text());
    }
    return sightings;
  });
  console.log(view.head,JSON.stringify(metrics));
  process.exitCode=verdict(info,problems,'webgpu');
} finally {
  await browser.close();
  await server.close();
}
const pieces=[];
for(const [column,kind] of ['house','shop','lamp'].entries()) for(const [row,d] of [20,8,2].entries()){
  const input=await sharp(out+'/'+kind+d+'.png').extract({left:555,top:280,width:490,height:340}).png().toBuffer();
  pieces.push({input,left:column*490,top:row*340});
}
await sharp({create:{width:1470,height:1020,channels:3,background:'#151515'}})
  .composite(pieces).png().toFile(out+'/detail.png');
