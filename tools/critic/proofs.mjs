// Capture both formats on the already-open production browser after the six
// release checks. Each uses the same harness calls and PNGs as tools/shoot.
import fs from 'node:fs';
import { installInsert } from './insert.mjs';
import path from 'node:path';
import { openGame, verdict } from '../lib/browser.mjs';
import { named, read, save } from './site.mjs';

export function proofs(revision, folder, options={}) {
  const out = named('',folder);
  const shots = options.followOnly ? [] : read(path.join(import.meta.dirname,'match.json'));
  if (options.extra) shots.push(...options.extra.filter((s)=>!options.followOnly || s.space==='follow'));
  return async (browser,url) => {
    for (const height of options.landscapeOnly ? [1080] : [1080,2880]) {
      const tall = height===2880, here = tall ? path.join(out,'tall') : out;
      const specs = tall ? shots.filter((s) => s.shiftY).map((s) => ({ ...s, shiftY:0 })) : shots;
      const query = new URLSearchParams({ harness:'',q:'high',seed:String(options.seed ?? 1) });
      const { page,info,problems } = await openGame(browser,url,{ width:1920,height,query });
      try {
        if (info.quality !== 'high' || info.backend !== 'webgpu' || info.software) throw new Error('Incorrect capture configuration');
        const report = { as:'S5', main:revision, size:[1920,height], backend:info.backend, adapter:info.adapter, card:info.card, quality:info.quality, shots:{}, specs, problems };
        fs.mkdirSync(here,{recursive:true});
        await page.evaluate((s) => window.__bluehour.addShots(s),specs.filter((s)=>s.space!=='follow'));
        const insert=specs.find((s)=>s.stop)?.stop;
        if(insert) await page.evaluate(installInsert,{ first:354,back:429,spec:insert });
        const seen = new Map();
        for (const spec of specs) {
          const { name }=spec;
          const result = await page.evaluate(async (shot) => {
            const h = window.__bluehour;
            window.__criticFrame=-1;
            if (shot.space==='follow') {
              h.bot(!shot.replay);
              h.botSkill(1);
              await h.load({seed:shot.seed,inputs:shot.replay});
              // skip() omits camera rendering, which changes the lens on
              // approach to a delivery. Replay the exact full film history.
              const target=Math.round(shot.time*60);
              if (shot.stop && (target<354 || target>=429)) throw new Error('Skim falls outside insert');
              const steps=shot.stop ? 354 : target;
              await h.step(steps);
              if(shot.stop) {
                for(let i=steps;i<target;i++) {
                  window.__criticFrame=i;
                  await h.step(1);
                }
                window.__criticFrame=target;
              }
            } else if(shot.name.startsWith('walk-')) {
              // Half a second walking up the pavement, ending on the named
              // position. Let the game's temporal filters see the motion.
              const initial={ ...shot, at:shot.at-.7, time:shot.time-.5 };
              h.addShots([initial]);
              await h.shot(shot.name);
              h.addShots([shot]);
              for(let i=1;i<30;i++){
                h.engine.shot={ ...shot,at:initial.at+i*.7/30 };
                await h.step(1);
              }
              h.engine.shot=shot;
            } else await h.shot(shot.name);
            const pic = await h.capture('image/png');
            const data = await new Promise((ok,no) => {
              const reader = new FileReader();
              reader.onload = () => ok(reader.result.split(',')[1]);
              reader.onerror = () => no(reader.error);
              reader.readAsDataURL(pic);
            });
            const e=h.engine, c=e.ctx.courier;
            return { data, stats:h.stats(), lens:{ position:e.camera.position.toArray(),
              quaternion:e.camera.quaternion.toArray(), fov:e.camera.fov, metres:c.distance,
              altitude:c.altitude, time:e.clock.info.time, phase:e.ctx.run.phase,
              water:e.ctx.air?.ground?.waterDepth, mode:c.mode } };
          },spec);
          const buf = Buffer.from(result.data,'base64');
          if (buf.readUInt32BE(16)!==1920 || buf.readUInt32BE(20)!==height) throw new Error('Incorrect output size for '+name);
          fs.writeFileSync(path.join(here,name+'.png'),buf);
          for (const [other,previous] of seen) if (previous.equals(buf)) problems.push('Identical pictures '+other+' and '+name);
          seen.set(name,buf);
          report.shots[name] = { ...result.stats,lens:result.lens };
          if (problems.length) {
            save(path.join(here,'summary.json'),report);
            throw new Error(problems[0]);
          }
          console.log(name,height,result.stats.drawCalls,'draws');
        }
        const after = await page.evaluate(() => window.__bluehour.info());
        report.faults = after.faults;
        save(path.join(here,'summary.json'),report);
        if (verdict(after,problems,'webgpu')) throw new Error('Fault in production capture, see summary.json');
      } finally { await page.close(); }
    }
  };
}
