// Fresh pilot, 350 ms reaction, fixed 120 Hz. Leave the pilot AI out of this test.
// node tools/critic/beginner.mjs 0800 <main revision> [rules|browser]
import path from 'node:path';
import { loadGame } from './streets.mjs';
import { main, makeSite, named, queued, read, save, session } from './site.mjs';
import { openGame, verdict } from '../lib/browser.mjs';

const [name,ref,mode] = process.argv.slice(2);
const revision=main(ref), here=named('',name), record=path.join(here,'beginner.json');
const late=42, steps=3600, minimum=12;
if(!mode||mode==='rules'){
  const {house,grey,rig}=await loadGame(revision,path.join(here,'beginner-rules'));
  if(grey.length) throw Error('Incomplete game '+grey.join());
  const trials=[];
  // Retain the first four seeds from the earlier test. Add the rest of the bridge and the ordinary seventh flight.
  for(let i=0;i<12;i++){
    for(let prior=0;prior<7;prior++){
      const hand=i<9?'late':i===9?'floor':i===10?'ceiling':'tapping';
      const seed=prior<4?5001+4*i+prior:5201+3*i+prior-4;
      trials.push(simulate(house,seed,prior,hand));
    }
  }
  save(record,{revision,rig,lagMs:1000*late/120,minimumMs:1000*minimum/120,steps,trials});
  const first=trials.filter(t=>t.prior<3);
  console.log('Survived 30 s',first.filter(t=>t.ok).length,'/',first.length,'first three,',
    trials.filter(t=>t.prior>=3&&t.prior<6&&t.ok).length,'/ 36 bridge,',
    trials.filter(t=>t.prior===6&&t.ok).length,'/ 12 ordinary');
  console.table(trials.slice(0,7).map(({seed,prior,metres,checks,presses,phase,hit})=>({seed,prior,metres,checks,presses,phase,hit})));
}
if(!mode||mode==='browser') {
  if(read(record).revision!==revision)throw Error('Different revision for rules and browser');
  await makeSite(revision);
  queued(name,revision,'turn');
}
if(mode==='turn'){
  const {trials,revision:used}=read(record);
  if(used!==revision)throw Error('Different revision for rules and browser');
  await session(await makeSite(revision),async({browser,url,missing})=>{
    // Empty query and a new profile use the real save counter. No forced runs.
    const {page,info,problems}=await openGame(browser,url,{query:'',width:1920,height:1080});
    const rows=await page.evaluate(async list=>{
      const h=window.__bluehour;
      const rows=[];
      for(const {seed,inputs,prior,metres,checks,phase} of list){
        await h.load({seed,inputs});
        const book=Object.keys(localStorage).map(k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}}).find(x=>Number.isInteger(x?.runs));
        const stored=book?.runs??0;
        // Full rules and collision, with sparse draws, never a frame-rate test.
        let reached14=false;
        for(let i=0;i<30;i++){
          await h.skip(118/120);
          await h.step(1);
          if(i===13)reached14=h.engine.ctx.run.phase==='flying';
        }
        const e=h.engine,c=e.ctx.courier,r=e.ctx.run;
        const hit=e.events.log.find(t=>t.type==='hit'&&!t.data.forgiven);
        const row={seed,prior,stored,reached14,metres:c.distance,phase:r.phase,checks:r.tokens,hit:hit?.time??null,
          time:e.clock.info.time,same:r.phase===phase&&Math.abs(c.distance-metres)<.02&&r.tokens===checks};
        rows.push({...row,ok:stored===prior&&row.same&&(prior>=6||reached14)&&(prior>=3||(!hit&&r.phase==='flying'&&row.time>=30))});
        // Finish an interrupted flight before resetting, just like a player.
        if(prior<6&&r.phase==='flying'&&c.distance<301)await h.skip(2);
        if(prior<6&&r.phase!=='flying'&&r.phase!=='over')await h.skip(8);
      }
      return rows;
    },trials.slice(0,7));
    const ok=!missing.length&&verdict(await page.evaluate(()=>window.__bluehour.info()),problems,info.backend)===0&&rows.every(r=>r.ok);
    save(path.join(here,'beginner-browser.json'),{revision,backend:info.backend,quality:info.quality,ok,rows,problems,missing});
    console.table(rows);
    if(!ok)throw Error('Check beginner-browser.json');
  },{port:0,deadline:55000});
}

function simulate(house,seed,prior,hand){
  house.forced.runs=prior;
  house.start(seed);
  const {courier:c,pieces,run}=house.ctx;
  const delay=Array(late).fill(false),log=[];
  let burn=false,held=minimum,presses=0,highest=0;
  for(let tick=0;tick<steps;tick++){
    // Chase the next claim check individually, no knowledge of the hazards.
    // A poor estimate of its middle and a delayed response cause overshoot.
    let next;
    for(const p of pieces)for(const o of p.tokens)if(!o.taken&&o.at>c.distance&&
      o.at<c.distance+1.7*Math.max(6,c.speed)&&(!next||o.at<next.at))next=o;
    const target=next?next.y-.9+.7*Math.sin(next.at+seed):3.5;
    const want=hand==='late'?c.altitude+.3*c.velocity.y<target:
      hand==='floor'?false:hand==='ceiling'||(tick%84)<42;
    const earlier=delay[tick%late];
    delay[tick%late]=want;
    if(earlier!==burn&&held>=minimum){burn=earlier;held=0;if(burn)presses++;}
    if(!log.length||log.at(-1).burn!==burn)log.push({burn,n:0});
    log.at(-1).n++;held++;
    house.step(burn);
    highest=Math.max(highest,c.altitude);
  }
  const hit=house.events.log.find(e=>e.type==='hit'&&!e.data.forgiven);
  return {seed,prior,hand,metres:c.distance,highest,checks:run.tokens,presses,phase:run.phase,
    hit:hit?{time:hit.time,kind:hit.data.kind}:null,ok:!hit&&run.phase==='flying',
    inputs:log.map(t=>t.n+':'+(t.burn?'B':'')).join(',')};
}
