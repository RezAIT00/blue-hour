// A pose from the actual planner for each shop hazard. Use through the GPU queue.
import fs from 'node:fs';
import { launch, openGame, serve, verdict } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
const root = process.cwd(), out = 'out/S2/' + (process.argv[2] ?? 'shops');
const view = await openView(root,'S2','shop');
const { server, url } = await serve(root,view.dir,{ onSave(name,bytes) {
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(out+'/'+name,bytes);
} });
const browser = await launch();
try {
  const { page, info, problems } = await openGame(browser,url,{ width:1440,height:810,query:new URLSearchParams({ harness:'',seed:'1',q:'high' }) });
  const report = await page.evaluate(async () => {
    const h = window.__bluehour;
    const result = [], night = [];
    for (const kind of ['hangingSign','awning']) {
      let spec;
      for (let seed=1; seed<10 && !spec; seed++) {
        await h.load({seed,forced:{hazard:kind,empty:false}});
        spec = h.engine.ctx.pieces.flatMap(p=>p.hazards).find(x=>x.kind===kind);
      }
      if (!spec) throw Error('No ' + kind + ' in planner');
      result.push(spec);
      const sign=kind==='hangingSign';
      for (let k=0;k<5;k++) {
        const name = kind+k;
        const hand=spec.side==='right'?1:-1;
        const [position,target,lens]=[
          [[-3.4*hand,spec.y+.55,-5.2],[1.8*hand,spec.y+.25,0],28],
          [[-.16,spec.y+.23,-3.53],[0,spec.y+.21,0],28],
          [[-.4,spec.y+.19,-28],[0,spec.y,0],39],
          sign?[[.403,spec.y+.68,-.617],[.723,spec.y+.615,0],28]:
            [[-1.954*hand,spec.y-.142,-.847],[-1.116*hand,spec.y-.081,.067],27],
          [[-.88*hand,spec.y+.46,3.714],[0,spec.y+.18,0],27],
        ][k];
        const shot={name,space:'street',at:spec.at,hazard:kind,time:.2+k*spec.period*.25,position,target,focalLengthMm:lens};
        if(k===2)night.push({...shot,night:1,rain:1});
        h.addShots([shot]);
        await h.shot(name);
        await h.streamed();
        await h.step(6);
        const body = await h.capture('image/png');
        await fetch('/__save/'+name+'.png',{method:'POST',body});
      }
    }
    for(const quality of ['high','low']){
      await h.load({seed:1,quality});
      for(const shot of night){
        const name=shot.hazard+quality;
        h.addShots([{...shot,name}]);
        await h.shot(name);
        await h.step(6);
        const body=await h.capture('image/png');
        const res=await fetch('/__save/'+name+'.png',{method:'POST',body});
        if(!res.ok)throw Error(await res.text());
      }
    }
    return result;
  });
  console.log(JSON.stringify(report));
  process.exitCode = verdict(info,problems,'webgpu');
} finally {
  await browser.close();
  await server.close();
}
