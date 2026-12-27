// Repeat the close and matching portrait cameras in one GPU turn. Use from the repo
// root with the GPU queue. Save comparisons under out/S2, never under public.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { launch, openGame, serve, verdict } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
const root=process.cwd(), key=process.argv[2];
if (!/^[\w-]+$/.test(key ?? '')) throw Error('Give a new comparison name');
const out='out/S2/'+key, ref=out+'-ref';
const pickupsOnly=process.argv.includes('--pickups');
fs.mkdirSync(ref,{recursive:true});
fs.mkdirSync(out,{recursive:true});
const view=await openView(root,'S2','look');
const {server,url}=await serve(root,view.dir,{onSave(name,bytes) {
  if (!/^[a-zA-Z0-9]+\.png$/.test(name)) throw Error('Bad comparison name');
  const parent = /(?:Ref|Portrait)\.png$/.test(name) ? ref : out;
  fs.writeFileSync(parent+'/'+name,bytes);
}});
const browser=await launch();
try {
  const {page,info,problems}=await openGame(browser,url,{width:960,height:1280,
    query:new URLSearchParams({harness:'',q:'high',seed:'1'})});
  const list=JSON.parse(fs.readFileSync('art/objects/shots.json','utf8'));
  await page.evaluate(s=>window.__bluehour.addShots(s),list);
  const close=['hydrant40','hydrant150','lamp40','lamp150','crook','pipe40','pipe150'];
  for (const [name,width,height] of pickupsOnly ? [] : [...close.map(n=>[n,1920,1080]),
       ['hydrantRef',960,1280],['hydrantPortrait',1200,1500],
       ['pipeRef',1152,768],['lampRef',1920,2880]]) {
    await page.setViewportSize({width,height});
    const size=await page.evaluate(async name=>{
      const h=window.__bluehour;
      h.engine.resize();
      await h.shot(name);
      await h.streamed();
      const body=await h.capture('image/png');
      const answer=await fetch('/__save/'+name+'.png',{method:'POST',body});
      if (!answer.ok) throw Error(await answer.text());
      const c=h.engine.options.canvas;
      return [c.width,c.height];
    },name);
    console.log(name,size,view.head);
    if (size[0]!==width || size[1]!==height) throw Error('Unexpected size');
  }
  await page.setViewportSize({width:1600,height:900});
  const marks=await page.evaluate(async ()=>{
    const h=window.__bluehour;
    h.engine.resize();
    // The game selects the actual deliveries and tags. Hide the rider and
    // other scenery to inspect the pickup fittings at their mounting points.
    h.isolate(['objects','street']);
    let tag,delivery;
    for(let seed=1; seed<12 && !(tag && delivery); seed++) {
      await h.load({seed,forced:{empty:false}});
      const pieces=h.engine.ctx.pieces;
      tag=pieces.flatMap(p=>p.tokens).find(t=>!t.taken && t.at>40 && t.at<105);
      const all=pieces.flatMap(p=>p.deliveries).filter(d=>d.state==='open' && d.at>35 && d.at<125);
      delivery=all.find(d=>d.hatch.name==='36 floor 2 window 6') ?? all[0];
    }
    if (!(tag && delivery)) throw Error('No open hatch and tag in sample');
    const {x,y}=delivery.hatch, side=Math.sign(x);
    const shots=[
      ['tagNear',tag.at,[.18,tag.y+.12,-.91],[0,tag.y,0],34],
      ['tagFlight',tag.at,[0,tag.y-.09,-10],[0,tag.y,0],32],
      ['tagFar',tag.at,[0,tag.y-.28,-40],[0,tag.y,0],32],
      ['lantern40',delivery.at,[x-side*.94,y+delivery.hatch.height*.5-.207,-delivery.hatch.width*.5-.37],[x-side*.6,y+delivery.hatch.height*.5-.214,-delivery.hatch.width*.5-.039],26],
      ['lantern',delivery.at,[x-side*1.202,y+delivery.hatch.height*.5-.21,-delivery.hatch.width*.5-.46],[x-side*.6,y+delivery.hatch.height*.5-.21,-delivery.hatch.width*.5-.039],31],
      ['tray',delivery.at,[x-side*1.18,y-delivery.hatch.height*.5+.37,-.26],[x-side*.2,y-delivery.hatch.height*.5+.1,0],29],
      ['hatchFlight',delivery.at,[0,y-.2,-13],[x-side*.15,y,0],32],
      ['hatchNear',delivery.at,[x-side*2.91,y+.53,-2.2],[x-side*.15,y,0],32],
      ['hatchFar',delivery.at,[0,y-.52,-45],[0,y,0],32],
      ['hatchFront',delivery.at,[x-side*2.77,y+.02,-.47],[x-side*.15,y,0],29],
    ];
    for (const [name,at,position,target,focalLengthMm] of shots) {
      h.addShots([{name,space:'street',at,position,target,focalLengthMm,time:1.5}]);
      await h.shot(name);
      const save=async (id)=>{
        const body=await h.capture('image/png');
        const result=await fetch('/__save/'+id+'.png',{method:'POST',body});
        if(!result.ok) throw Error(await result.text());
      };
      await save(name);
      if (name==='hatchFront') {
        const d=h.engine.ctx.pieces.flatMap(p=>p.deliveries).find(d=>d.id===delivery.id);
        if(!d)throw Error('No diagnostic address');
        d.state='done';
        await h.step(11);
        await save('received');
        await h.step(68);
        await save('falling');
        // Cycle the four fittings on one sill, keeping this camera and pose.
        const original=d.id;
        for(let kind=0;kind<4;kind++) {
          d.id=200000+kind;
          await h.step(1);
          await save('kit'+kind);
        }
        d.id=original;
        await h.step(24);
        await save('closed');
      }
    }
    return {seed:h.engine.seed,tag,delivery};
  });
  console.log(JSON.stringify(marks));
  process.exitCode=verdict(info,problems,'webgpu');
} finally {
  await browser.close();
  await server.close();
}
for (const script of pickupsOnly ? [] : ['compare','lamp-pair','pipe-pair']) {
  execFileSync(process.execPath,['art/objects/'+script+'.mjs',key],{stdio:'inherit',windowsHide:true});
}
