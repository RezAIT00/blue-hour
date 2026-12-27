// A local film for a critic round. Six 3-second in-game passages at 1080p60.
// Each passage starts at tick zero. The approach is drawn in full. JPEGs go
// straight to the CPU encoder. Fully checked segments survive a ticket break.
// node tools/critic/reel.mjs --main SHA --name 0500 [--part 0,1]
import fs from 'node:fs';
import path from 'node:path';
import { spawn,execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { turnHolder } from '../lib/queue.mjs';
import { openGame, verdict } from '../lib/browser.mjs';
import { parseArgs } from '../lib/args.mjs';
import { main, makeSite, named, queued, read, save, session, command } from './site.mjs';

const args=parseArgs(process.argv.slice(2));
const dir=named('film',args.name), at=(name)=>path.join(dir,name), manifest=at('film.json');
const count=180,width=1920,height=1080,rate=60;
const clips=[
  {name:'blue-canal', block:'canalGrand',night:0,rain:0,from:0},
  {name:'blue-broome',block:'broomeSpring',night:0,rain:0,from:240},
  {name:'night-canal',block:'canalGrand',night:1,rain:1,from:570},
  {name:'night-broome',block:'broomeSpring',night:1,rain:1,from:90},
  {name:'dawn-canal',block:'canalGrand',night:2,rain:0,from:450},
  {name:'dawn-broome',block:'broomeSpring',night:2,rain:0,from:555},
];
const prior=fs.existsSync(manifest) ? read(manifest) : null;
const film={revision:main(args.main??prior?.revision),width,height,rate,seed:1,count:clips.length*count,clips};
if(prior && JSON.stringify(prior)!==JSON.stringify(film)) throw new Error('Use a fresh reel name for a new revision or cut.');
const build=await makeSite(film.revision);
const asked=args.part ? String(args.part).split(',').map(Number) : clips.map((_,i)=>i);
if(asked.some(i=>!Number.isInteger(i)||!clips[i])) throw new Error('Unknown passage');
const missing=()=>asked.filter(i=>!fs.existsSync(at(clips[i].name+'.json')));
function inspect(movie,n) {
  const json=execFileSync('ffprobe',['-v','error','-show_streams','-of','json',movie],{encoding:'utf8',windowsHide:true});
  const [v]=JSON.parse(json).streams;
  if(v.codec_name!=='h264'||v.width!==width||v.height!==height||v.avg_frame_rate!=='60/1'||+v.nb_frames!==n)
    throw new Error('Incomplete film '+movie);
}
async function passage({clip,count,seed}) {
  const h=window.__bluehour,e=h.engine;
  h.bot(true);
  h.botSkill(1);
  const {night,rain,block,from}=clip;
  await h.load({seed,forced:{night,rain,block}});
  await h.step(from);
  const rows=[];
  for(let i=0;i<count;i++) {
    await e.chunks.settled();
    const blob=await h.capture('image/jpeg',.97,1/60);
    const c=e.ctx.courier, d=c.distance, p=e.ctx.pieces.find(p=>p.startDistance<=d && p.startDistance+p.length>d);
    const response=await fetch('/__save/'+String(i).padStart(6,'0')+'.jpg',{method:'POST',body:blob});
    if(!response.ok) throw new Error('Film pipe failed');
    rows.push([i+from,e.clock.info.time,d,c.altitude,c.mode,p?.block??p?.crossing,e.ctx.run.night,e.ctx.run.rain]);
  }
  return {rows,hash:h.stateHash(),steps:e.clock.info.frame,phase:e.ctx.run.phase};
}
async function turn() {
  let pipe,failure;
  const start=Date.now(),todo=missing();
  await session(build,async({browser,url,missing:misses})=>{
    const query=new URLSearchParams({q:'high',seed:'1',harness:''});
    const {page,info,problems}=await openGame(browser,url,{width,height,query});
    if(verdict(info,problems,'webgpu')!==0 || info.quality!=='high') throw new Error('Expected hardware High');
    for(const i of todo) {
      const clip=clips[i],movie=at(clip.name+'.mp4');
      if(i!==todo[0] && Date.now()-start>95000) break;
      console.log(clip.name,'at',new Date().toISOString());
      const child=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-threads','2','-framerate','60','-f','image2pipe','-vcodec','mjpeg','-i','pipe:0',
        '-vf','scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=limited:flags=accurate_rnd+full_chroma_int+lanczos,format=yuv420p',
        '-an','-c:v','libx264','-preset','veryfast','-crf','16','-threads','4','-profile:v','high','-colorspace','bt709',
        '-color_primaries','bt709','-color_trc','iec61966-2-1','-video_track_timescale','60000',movie],
        {windowsHide:true,stdio:['pipe','ignore','inherit']});
      const ended=once(child,'close');
      pipe=child.stdin;
      pipe.on('error',e=>{failure=e;});
      let result;
      try {result=await page.evaluate(passage,{clip,count,seed:film.seed});}
      finally {
        pipe.end();
        const [code]=await ended;
        if(failure || code!==0) throw failure??new Error('Encoder exited '+code);
      }
      const after=await page.evaluate(()=>window.__bluehour.info());
      if(verdict(after,problems,'webgpu')!==0 || misses.length || result.phase==='over' ||
        !result.rows.some(r=>r[5]===clip.block) || result.rows.some(r=>r[6]!==clip.night || r[7]!==clip.rain)) {
        console.error(result.rows[0],result.rows.at(-1),result.phase);
        throw new Error('Invalid passage '+clip.name);
      }
      inspect(movie,count);
      save(at(clip.name+'.json'),{clip,...result});
    }
  },{deadline:153000,onSave:(_,bytes)=>{
    if(failure || pipe.writableLength>96*1024*1024) throw failure??new Error('Encoder fell behind');
    pipe.write(bytes);
  }});
}
function finish() {
  const movie=at(args.name+'.mp4'),parts=at('parts.txt');
  fs.writeFileSync(parts,clips.map(c=>"file '"+c.name+".mp4'").join('\n'));
  command('ffmpeg',['-y','-v','error','-f','concat','-i',parts,'-c','copy','-movflags','+faststart',movie],15000);
  inspect(movie,film.count);
  console.log(movie);
}
if(args._[0]==='turn') {
  const began=Date.now();
  await turn();
  if(Date.now()-began<107000 && clips.every(c=>fs.existsSync(at(c.name+'.json')))) {
    finish();
    process.env.BLUEHOUR_TURN=turnHolder();
    command(process.execPath,['tools/critic/playback.mjs','turn','--name',args.name],54000);
  }
}
else {
  if(!prior) save(manifest,film);
  while(missing().length) {
    const before=missing().length;
    queued('turn','--main',film.revision,'--name',args.name,'--part',asked.join(','));
    if(before===missing().length) throw new Error('No progress during ticket');
  }
  if(clips.every(c=>fs.existsSync(at(c.name+'.json')))) {
    finish();
  }
}
