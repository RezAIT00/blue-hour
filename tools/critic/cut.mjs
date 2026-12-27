// One production build, independently resumable cuts. The only sound source
// is the game's frame log. No screen grabs, intermediate JPEG files or retime.
// node tools/critic/cut.mjs --name release --main SHA --plan tools/critic/cut.json
// node tools/critic/cut.mjs finish --name release --wav out/critic/film/release/release.wav
import fs from 'node:fs';
import path from 'node:path';
import { spawn,execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { titleLayer } from './title.mjs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from '../lib/args.mjs';
import { openGame, verdict } from '../lib/browser.mjs';
import { turnHolder } from '../lib/queue.mjs';
import { git } from '../lib/view.mjs';
import { main, makeSite, named, queued, read, root, save, session, command } from './site.mjs';
import { captureTurn } from './film-page.mjs';
import { installInsert } from './insert.mjs';

const args=parseArgs(process.argv.slice(2)), what=args._[0]??'record', name=args.name;
const dir=named('film',name), at=(...p)=>path.join(dir,...p), index=at('film.json');
const width=1920,height=1080,rate=60;
const old=fs.existsSync(index)?read(index):null;
if(!old&&!args.plan)throw Error('Supply a plan file for the first invocation');
const revision=main(args.main??old?.revision);
const plan=args.plan?read(args.plan):old.plan;
const source=(p)=>git(root,['show',revision+':'+p]);
const scenes=plan.map(s=>{
  const {id,seed,from,count,block,night,rain,lens}=s;
  if(!/^[a-z][a-z0-9-]+$/.test(id)||!Number.isSafeInteger(seed)||seed<1||
    !Number.isInteger(from)||from<0||!Number.isInteger(count)||count<1||count>600||
    ![0,1,2].includes(night)||![0,1].includes(rain)||!['game','skim'].includes(lens))
    throw Error('Invalid shot '+id);
  const film={id,seed,trim:from,count,done:0,forced:{block,night,rain},replay:s.inputs??null};
  if(s.controls){
    if(!/^[a-z0-9-]+\.txt$/.test(s.controls))throw Error('Use a controls file from tools/critic');
    film.replay=old?.scenes.find(r=>r.id===id)?.replay??fs.readFileSync(path.join(import.meta.dirname,s.controls),'utf8').trim();
  }
  if(s.near)film.near=s.near;
  if(s.titleFrames){
    if(s.titleFrames!==90||s.count<90||s!==plan.at(-1))throw Error('Only the last 90 pictures carry the title');
    film.titleFrames=s.titleFrames;
  }
  if(s.insert){
    const {first,back,spec}=s.insert;
    if(!Number.isInteger(first)||!Number.isInteger(back)||first<from||back>from+count||back-first<60||back-first>90||
       !['pavement','nozzles','parcel'].includes(spec?.name)||lens==='skim')throw Error('Invalid lens edit');
    film.insert=s.insert;
  }
  if(lens==='skim'){
    const spec=JSON.parse(source('art/fx/shots.json')).find(t=>t.name==='skimG1');
    if(seed!==1||!spec||spec.space!=='road'||from<354||from>410)throw Error('Wrong run for skim');
    film.replay=source('src/game/tools/film-g1.txt').trim();
    if(s.advance!==undefined){
      if(!(s.advance>=0&&s.advance<=3&&s.lift>=0&&s.lift<=1.5))throw Error('Check the kerb movement');
      const tiltAt=s.tiltAt??6.38,tiltTime=s.tiltTime??.53;
      if(!(tiltAt>=6&&tiltAt<=7&&tiltTime>=.1&&tiltTime<=1))throw Error('Check the kerb tilt');
      Object.assign(spec,{advance:s.advance,lift:s.lift,...(s.tiltAt==null&&s.tiltTime==null?{}:{tiltAt,tiltTime})});
    }
    film.insert={first:354,back:s.back??411,spec};
  }
  return film;
});
if(!scenes.length||new Set(scenes.map(s=>s.id)).size!==scenes.length)throw Error('Missing or repeated shot ID');
const count=scenes.reduce((n,s)=>n+s.count,0);
const film={revision,width,height,rate,count,plan,scenes};
if(old&&JSON.stringify(old)!==JSON.stringify(film))throw Error('New plan or revision needs a fresh film name');
if(!old){
  fs.mkdirSync(at('art','audio'),{recursive:true});
  fs.writeFileSync(at('art','audio','capture.mjs'),source('art/audio/capture.mjs'));
  save(index,film);
}
function probe(movie,n,sound=false){
  const data=JSON.parse(execFileSync('ffprobe',['-v','error','-count_packets','-show_streams','-of','json',movie],{windowsHide:true,encoding:'utf8'}));
  const v=data.streams.find(s=>s.codec_type==='video'),a=data.streams.find(s=>s.codec_type==='audio');
  if(v?.codec_name!=='h264'||v.width!==width||v.height!==height||v.avg_frame_rate!=='60/1'||
    +v.nb_read_packets!==n||Math.abs(+v.duration-n/rate)>.001)throw Error('Bad frames or duration in '+movie);
  if(sound&&(a?.codec_name!=='aac'||a.channels!==2||+a.sample_rate!==48000||Math.abs(+a.duration-n/rate)>.022||
    Math.abs(+a.start_time- +v.start_time)>.001))throw Error('Bad sound or sync in '+movie);
  return data;
}
const todo=()=>scenes.filter(s=>!fs.existsSync(at(s.id,'track.json')));
async function record(s){
  const started=Date.now();
  if(!turnHolder())throw Error('Expected a queued turn');
  const target=at(s.id,'scene.mp4'),tmp=at(s.id,'scene.part.mp4');
  fs.mkdirSync(at(s.id),{recursive:true});
  if(fs.existsSync(target))throw Error('Check unindexed take '+s.id);
  const audio=await import(pathToFileURL(at('art','audio','capture.mjs')).href);
  let sent=0,pipe,error;
  const result=await session(await makeSite(revision),async({browser,url,missing})=>{
    const query=new URLSearchParams({q:'high',harness:'',seed:String(s.seed)});
    const {page,info,problems}=await openGame(browser,url,{width,height,query});
    if(verdict(info,problems,'webgpu')||info.quality!=='high')throw Error('Expected High hardware');
    await page.evaluate(async s=>{
      const h=window.__bluehour;
      h.bot(!s.replay);h.botSkill(1);
      await h.load({seed:s.seed,forced:s.forced,inputs:s.replay??undefined});
      h.perf(true);
    },s);
    if(s.insert)await page.evaluate(installInsert,s.insert);
    const title=at(s.id,'title.png');
    const words=s.titleFrames?await titleLayer(page,title):null;
    const rgb='scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=limited:flags=accurate_rnd+full_chroma_int+lanczos,format=yuv420p';
    await audio.arm(page);
    const child=spawn('ffmpeg',['-hide_banner','-v','error','-y','-threads','2','-framerate','60','-f','image2pipe','-vcodec','mjpeg','-i','pipe:0',
      ...(words?['-i',title,'-filter_complex',"[0:v]"+rgb+"[base];[base][1:v]overlay=eof_action=repeat:enable='gte(n,"+(s.count-s.titleFrames)+")'"]:['-vf',rgb]),
      '-an','-c:v','libx264','-preset','fast','-crf','15','-threads','4','-profile:v','high','-colorspace','bt709',
      '-color_primaries','bt709','-color_trc','iec61966-2-1','-video_track_timescale','60000',tmp],
      {windowsHide:true,stdio:['pipe','ignore','inherit']});
    const ended=once(child,'close');
    pipe=child.stdin;pipe.on('error',e=>{error=e;});
    let r;
    try{
      r=await page.evaluate(captureTurn,{film:s,budget:136000-(Date.now()-started),limit:s.count});
    }finally{
      pipe.end();
      const [code]=await ended;
      if(error||code!==0)throw error??Error('Video encoder exited '+code);
    }
    if(sent!==s.count||r.done!==s.count||r.track.length!==s.count||r.track.some(t=>t[6]!=='flying'))
      throw Error('Incomplete footage, or crash on '+s.id);
    const logged=await audio.save(page,at(s.id,'take.json'),60,s.trim);
    if(logged!==s.count)throw Error('Audio log has '+logged+' frames');
    const state=await page.evaluate(()=>{
      const h=window.__bluehour,e=h.engine;
      return {night:e.ctx.run.night,rain:e.ctx.run.rain,blocks:e.ctx.pieces.map(p=>p.block),parcelPictures:window.__parcelPictures??0};
    });
    if(missing.length||verdict(await page.evaluate(()=>window.__bluehour.info()),problems,'webgpu')||
      state.night!==s.forced.night||state.rain!==s.forced.rain)throw Error('Bad capture '+s.id);
    if(s.near&&!r.events.some(e=>e.type==='nearMiss'&&e.data.kind===s.near&&e.data.missedBy>0&&e.data.missedBy<=.15&&e.time*60>=s.trim))
      throw Error('The planned close pass is missing from the actual flight');
    if(s.insert?.spec.name==='parcel'&&!r.events.some(e=>e.type==='delivered'&&e.data.delivery===s.insert.spec.delivery&&e.time*60>=s.insert.first&&e.time*60<s.insert.back))
      throw Error('The delivery no longer coincides with its lens');
    if(s.insert?.spec.name==='parcel'&&state.parcelPictures<30)
      throw Error('Parcel visible for only '+state.parcelPictures+' frames');
    return {...r,state,words};
  },{port:0,deadline:151000,onSave:(file,buf)=>{
    if(error||pipe.writableLength>96*1024*1024)throw error??Error('Encoder fell behind');
    if(file!==String(sent).padStart(6,'0')+'.jpg'||buf[0]!==255||buf[1]!==216||buf.at(-1)!==217)
      throw Error('Out of order or damaged frame '+file);
    pipe.write(buf);sent++;
  }});
  probe(tmp,s.count);
  fs.renameSync(tmp,target);
  save(at(s.id,'track.json'),{revision,...result});
  console.log(s.id,s.count+' frames',result.track[0][2].toFixed(1)+' to '+result.track.at(-1)[2].toFixed(1)+' m',
    result.hash,(Date.now()-started)/1000+' s');
}

function list(){
  if(todo().length)throw Error('Missing one or more scenes');
  const clips=[];
  for(const s of scenes){
    const row=read(at(s.id,'track.json')), log=read(at(s.id,'take.json'));
    if(row.revision!==revision||row.done!==s.count||log.frames.length-log.trim!==s.count||
       log.frames[0]?.seed!==s.seed||!fs.existsSync(at(s.id,'scene.mp4')))throw Error('Damaged take '+s.id);
    clips.push({take:s.id+'/take.json',seed:s.seed,in:0,out:s.count});
  }
  save(at('cut.json'),{fps:rate,frames:count,clips});
  fs.writeFileSync(at('parts.txt'),scenes.map(s=>"file '"+s.id+"/scene.mp4'").join('\n'));
  console.log(at('cut.json'),count/rate+' s');
}

function finish(){
  if(!turnHolder())throw Error('Queue the mux');
  list();
  for(const s of scenes)probe(at(s.id,'scene.mp4'),s.count);
  const wav=path.resolve(args.wav);
  const raw=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',wav],{encoding:'utf8',windowsHide:true}));
  const a=raw.streams[0];
  if(a?.channels!==2||+a.sample_rate!==48000||+a.duration_ts!==800*count)throw Error('Expected stereo 48 kHz and exactly '+800*count+' samples per channel');
  const movie=at(name+'.mp4'),tmp=at(name+'.part.mp4');
  if(fs.existsSync(movie))throw Error('A finished film already exists here');
  command('ffmpeg',['-v','error','-y','-f','concat','-safe','1','-i',at('parts.txt'),'-i',wav,
    '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','320k','-ar','48000','-movflags','+faststart',tmp],85000);
  const streams=probe(tmp,count,true);
  fs.renameSync(tmp,movie);
  save(at('delivery.json'),{revision,count,seconds:count/rate,bytes:fs.statSync(movie).size,...streams});
  console.log(movie);
}
if(what==='turn'){
  const scene=todo().find(s=>s.id===args.shot);
  if(!scene)throw Error('Unknown or complete shot');
  await record(scene);
}else if(what==='record'){
  await makeSite(revision);
  for(const s of todo()) {
    if(args.shot&&args.shot!==s.id)continue;
    queued('turn','--name',name,'--shot',s.id);
  }
  if(!todo().length)list();
}else if(what==='finish'){
  if(!args.wav)throw Error('Provide the WAV rendered from cut.json');
  queued('mux','--name',name,'--wav',path.resolve(args.wav));
}else if(what==='mux')finish();
else if(what==='list')list();
else if(what!=='plan')throw Error('Use plan, record, list or finish');

