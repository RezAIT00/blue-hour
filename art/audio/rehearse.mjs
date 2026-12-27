// Reuse a live test's existing queued, muted browser. No captures or
// uploads to the film team. Use their exact camera timing when requested.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openGame } from '../../tools/lib/browser.mjs';
import { arm,save } from './capture.mjs';

export async function rehearse(browser,url,insert) {
  const {page,problems}=await openGame(browser,url,{width:640,height:360,query:'harness&q=low&seed=1'});
  try {
    const replay=readFileSync('src/game/tools/film-g1.txt','utf8').trim();
    await page.evaluate(inputs=>{
      const h=window.__bluehour;
      h.bot(false);
      return h.load({seed:1,inputs});
    },replay);
    if (insert) {
      const {installInsert}=await import('../../tools/critic/insert.mjs');
      const spec=JSON.parse(readFileSync('art/fx/shots.json')).find(row=>row.name==='skimG1');
      await page.evaluate(installInsert,{first:354,back:465,spec});
    }
    await arm(page);
    await page.evaluate(async()=>{
      const h=window.__bluehour;
      for(let i=0;i<1260;i++){window.__criticFrame=i; await h.step(1);}
    });
    const path='out/S1/G1b/rehearsal.json';
    const pictures=await save(page,path);
    const {frames,events}=JSON.parse(readFileSync(path));
    const held=frames.filter(f=>f.curbMic>.5).length;
    const wet=frames.filter(f=>f.time>6.15 && f.time<6.6 && f.water>.3 && f.wash>.3).length;
    const shops=frames.filter(f=>f.shopL || f.shopR).length;
    const delivery=events.find(e=>e.type==='delivered')?.time;
    console.log({pictures,held,wet,shops,delivery});
    assert.equal(pictures,1260);
    assert.deepEqual(problems,[]);
    if (insert) assert.equal(held,111);
    return {replay,pictures,held,wet,shops,delivery};
  } finally {await page.close();}
}
