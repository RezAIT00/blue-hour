// Exercise the real Windows launcher in an isolated snapshot of main. The
// --only-build flag keeps the user's browser untouched. The launcher's own
// server hands the resulting build to Chromium with no query parameters.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { openView } from '../lib/view.mjs';
import { launch,openGame,verdict } from '../lib/browser.mjs';
import { turnHolder } from '../lib/queue.mjs';
import { main,named,queued,root,save } from './site.mjs';

const [, , name,turn]=process.argv;
if(!/^[a-z0-9-]+$/.test(name??'')) throw Error('Example: node tools/critic/door.mjs 0700');
const base=named('','door'), file=path.join(base,name+'.json'), work=path.join(base,'launcher');
if(fs.existsSync(file)) throw Error('Use a fresh test name so the record is preserved');
if(turn==='build') await buildLauncher(main());
else if(!turn) queued(name,'turn',main());
else {
  if(!turnHolder()) throw Error('Run the driver without the turn argument');
  const started=Date.now(), revision=main(process.argv[4]??'main');
  const record={started:new Date(started).toISOString(),revision,command:'play.cmd --only-build --folder',ok:false};
  try {
    const dist=await buildLauncher(revision);
    const {serve}=await import(pathToFileURL(path.join(work,'src/core/tools/play.mjs')).href);
    const {server,url}=await serve(dist,{port:0});
    let browser,timeout;
    try {
      browser=await launch();
      const expiry=new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Launcher check expired')),130000-(Date.now()-started))});
      await Promise.race([fly(browser,url,record),expiry]);
    } finally {
      clearTimeout(timeout);
      await browser?.close();
      server.closeAllConnections();
      server.close();
    }
    if(!record.ok)throw Error('Flight check failed');
  } catch(error) {
    record.ok=false;
    record.error=String(error.stack??error);
    throw error;
  } finally {
    save(file,record);
    console.log(name,revision.slice(0,12),record.ok?'FLYING':'FAIL',record.after??'',file);
  }
}

async function buildLauncher(revision) {
  process.env.BLUEHOUR_MAIN=revision;
  const view=await openView(root,undefined,'critic-door');
  if(view.head!==revision) throw Error('Wrong main snapshot');
  fs.mkdirSync(work,{recursive:true});
  // Vite can empty only this private output folder. Refuse redirected paths.
  const dist=path.join(work,'dist');
  for(const d of [base,work,dist]) if(fs.existsSync(d)&&fs.realpathSync.native(d)!==d) throw Error('Unexpected path '+d);
  for(const p of ['play.cmd','src','docs','tools/shots.json','vite.config.mjs','package.json','package-lock.json','tsconfig.json','index.html']){
    const src=path.join(view.dir,p);
    if(fs.existsSync(src))fs.cpSync(src,path.join(work,p),{recursive:true});
  }
  if(!fs.readFileSync(path.join(work,'src/core/tools/play.mjs'),'utf8').includes('--only-build'))
    throw Error('Check launcher options before opening any browser');
  const links=[];
  try {
    for(const [label,from] of [['public',view.dir],['node_modules',root]]){
      const source=path.join(from,label), dest=path.join(work,label);
      fs.symlinkSync(source,dest,'junction');
      links.push([dest,source]);
    }
    const output=execFileSync('cmd.exe',['/d','/c','.\\play.cmd','--only-build','--folder'],{
      cwd:work,windowsHide:true,timeout:45000,encoding:'utf8',stdio:['ignore','pipe','inherit']});
    console.log(output.trim());
    if(!output.includes('Built in '))throw Error('Launcher reported no build');
    const stamp=JSON.parse(fs.readFileSync(path.join(dist,'build.json'),'utf8'));
    if(stamp.from!=='folder'||!fs.existsSync(path.join(dist,'index.html')))throw Error('Missing private production build');
    return dist;
  } finally {
    // Only our temporary links, never the directories they point to.
    for(const [dest,source] of links) {
      if(!fs.lstatSync(dest).isSymbolicLink()||fs.realpathSync.native(dest)!==fs.realpathSync.native(source))throw Error('Link changed');
      fs.unlinkSync(dest);
    }
  }
}

async function fly(browser,url,record) {
  const {page,info,problems}=await openGame(browser,url,{query:'',width:1920,height:1080});
  Object.assign(record,{backend:info.backend,quality:info.quality,problems});
  await page.waitForFunction(()=>window.__bluehour.engine.ctx.run.phase==='ready' &&
    !window.__bluehour.engine.starting && document.getElementById('boot').hidden,null,{timeout:30000});
  const read=()=>page.evaluate(()=>{
    const e=window.__bluehour.engine,c=e.ctx.courier;
    return {phase:e.ctx.run.phase,metres:c.distance,height:c.altitude,frame:e.clock.info.frame,lost:e.lost,faults:e.faults.length};
  });
  record.title=await read();
  record.roundMs=await page.evaluate(()=>window.__bluehour.engine.roundMs??null);
  await page.keyboard.down('Space');
  try {
    await page.waitForFunction(()=>{const c=window.__bluehour.engine.ctx.courier;return c.distance>1&&c.altitude>.4&&!c.grounded},null,{timeout:8000});
    record.burn=await read();
  } finally { await page.keyboard.up('Space'); }
  await page.waitForFunction(d=>window.__bluehour.engine.ctx.courier.distance>d+1,record.burn.metres,{timeout:7000});
  record.after=await read();
  const final=await page.evaluate(()=>window.__bluehour.info());
  record.ok=verdict(final,problems,info.backend)===0&&!record.after.lost&&!record.after.faults &&
    record.after.frame>record.burn.frame && record.after.phase==='flying';
}
