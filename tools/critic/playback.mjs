// node tools/critic/playback.mjs --name g1-final [--cut]
// Local play-through of a delivered MP4 at 1:1, plus native decoded samples.
// A playback report is a decoder check. A person still has to inspect the pictures.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { parseArgs } from '../lib/args.mjs';
import { turnHolder } from '../lib/queue.mjs';
import { command,named,queued,read,save } from './site.mjs';
const argv=process.argv.slice(2);
const args=parseArgs(argv,['cut']);
const dir=named('film',args.name), film=read(path.join(dir,'film.json'));
const stem=args.name+(args.cut ? '-20s':'');
const mp4=path.join(dir,stem+'.mp4'), check=path.join(dir,'check',stem);
const count=args.cut ? 1200 : film.count;
if(film.rate!==60 || film.width!==1920 || film.height!==1080 || count>2400 || !fs.existsSync(mp4))
  throw new Error('Expected a complete 1080p60 film of at most 40 seconds.');
const digest=()=>createHash('sha256').update(fs.readFileSync(mp4)).digest('hex');
const verified=path.join(check,'verified.json');
if(args._[0]!=='turn') {
  if(film.clips && fs.existsSync(verified) && read(verified).sha256===digest()) {
    console.log('Existing 1× playback and samples match this file.');
    process.exit(0);
  }
  queued('turn',...argv);
  process.exit(0);
}
if(!turnHolder()) throw new Error('Playback requires a queued turn.');
fs.mkdirSync(check,{recursive:true});
const file=path.join(check,'play.html');
fs.writeFileSync(file,'<!doctype html><style>body {margin:0;background:black}video {width:1920px;height:1080px}</style><video muted playsinline preload="none" src="../../'+stem+'.mp4"></video>');
// A fresh offline profile with the system H.264 + AAC decoder. The user's
// browser, display and audio devices stay untouched.
const browser=await chromium.launch({ channel:'msedge',headless:true,args:['--mute-audio','--disable-background-timer-throttling','--autoplay-policy=no-user-gesture-required'] });
try {
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1,offline:true});
  await page.goto(pathToFileURL(file).href);
  const result=await page.evaluate(async()=>{
    const video=document.querySelector('video'), stalls=[], frames=[];
    const t0=performance.now();
    const ended=new Promise((resolve,reject)=>{
      video.onended=()=>resolve(true);
      video.onerror=()=>reject(new Error(video.error.message));
      setTimeout(()=>reject(new Error('Playback timeout')),50000);
    });
    video.onwaiting=()=>stalls.push(video.currentTime);
    const frame=(now,f)=>{
      frames.push([f.presentedFrames,f.mediaTime,now-t0,f.width,f.height]);
      if(!video.ended) video.requestVideoFrameCallback(frame);
    };
    video.requestVideoFrameCallback(frame);
    await video.play();
    await ended;
    const {totalVideoFrames,droppedVideoFrames,corruptedVideoFrames}=video.getVideoPlaybackQuality();
    return { totalVideoFrames,droppedVideoFrames,corruptedVideoFrames, seconds:video.duration, rate:video.playbackRate,
      width:video.videoWidth,height:video.videoHeight,css:[video.clientWidth,video.clientHeight], wallMs:performance.now()-t0,stalls,callbacks:frames.length,frames };
  });
  save(path.join(check,'play.json'),{revision:film.revision,...result});
  console.log({...result,frames:undefined});
  if(result.width!==1920||result.height!==1080||Math.abs(result.seconds-count/60)>.001||result.rate!==1) throw new Error('Playback dimensions, rate or duration mismatch.');
} finally { await browser.close(); }
// Unscaled pictures from the delivered bitstream, numbered by film frame.
// Judge the two short camera moves in the printed film, including both sides of each edit.
const inserts=film.insert ? [film.insert.first,film.insert.back].flatMap(n=>[n-1,n,n+1]) : [];
const moves=film.insert ? [105,270].flatMap(first=>Array.from({length:21},(_,j)=>first+j)) : [];
const picks=film.clips ? [] : [...new Set([...Array.from({length:40},(_,j)=>Math.floor(j*count/40)),
  ...[...inserts,...moves,90,209,384,386,387,393,401,425,516,565,579,595,615,638,640,738,739,840,1136,1151,1199,count-1].filter(n=>n>=0 && n<count)])].sort((a,b)=>a-b);
if(film.clips) {
  // Choose the ten glances in advance. No position hint is drawn on them.
  const glances=[12,162,270,326,370,520,634,773,897,1059];
  const extract=(vf,target)=>command('ffmpeg',['-hide_banner','-v','error','-y','-threads','3','-i',mp4,'-an','-vf',vf,
    '-fps_mode','passthrough','-q:v','1','-threads','2','-start_number','0',path.join(check,target)],60000);
  const scale='scale=320:180:flags=lanczos:in_color_matrix=bt709:out_color_matrix=bt601:out_range=full,format=yuvj444p';
  extract("select='"+glances.map(n=>'eq(n,'+n+')').join('+')+"',"+scale,'glance-%02d.jpg');
  extract("select='not(mod(n,5))',scale=224:126:flags=lanczos:in_color_matrix=bt709:out_color_matrix=bt601:out_range=full,format=yuvj444p,tile=6x6",'pass-%02d.jpg');
  save(path.join(check,'glances.json'),glances);
  save(verified,{sha256:digest()});
  console.log('Six chronological strips at 12 samples/s, and ten glances',glances);
  process.exit(0);
}
const select=picks.map(n=>'eq(n,'+n+')').join('+');
command('ffmpeg',['-hide_banner','-v','error','-y','-threads','3','-i',mp4,'-an','-vf',"select='"+select+"',scale=in_color_matrix=bt709:out_color_matrix=bt601:out_range=full,format=yuvj444p",'-fps_mode','passthrough','-q:v','1','-threads','2','-start_number','0',path.join(check,'sample-%04d.jpg')],65000);
for(const [i,n] of picks.entries()) fs.renameSync(path.join(check,'sample-'+String(i).padStart(4,'0')+'.jpg'),path.join(check,String(n).padStart(6,'0')+'.jpg'));
save(path.join(check,'frames.json'),picks);
console.log('Decoded',picks.length,'native samples in',check);
