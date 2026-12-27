// node tools/critic/screen.mjs --name g1-final
// All frames, in order. A row flags a place for inspection, never a verdict.
// CPU-only reading of the captured source JPEGs. No new game or video encode.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parseArgs } from '../lib/args.mjs';
import { named,read,save } from './site.mjs';
const args=parseArgs(process.argv.slice(2));
const dir=named('film',args.name), out=path.join(dir,'check');
const film=read(path.join(dir,'film.json'));
const {track,events}=read(path.join(dir,'track.json'));
if (!film.done || film.done>film.count || track.length!==film.done || film.rate!==60) throw new Error('Check track against film');
const file=(i)=>path.join('frames',String(i).padStart(6,'0')+'.jpg');
const W=480,H=270,tw=192,th=108;
const changes=[], cuts=[], frozen=[], jumps=[];
let last,prior;
let tiles=[];
sharp.cache(false);
sharp.concurrency(2);
fs.mkdirSync(out,{recursive:true});
function rotation(a,b) {
  const dot=Math.abs(a[10]*b[10]+a[11]*b[11]+a[12]*b[12]+a[13]*b[13]);
  return 360/Math.PI*Math.acos(Math.min(1,dot));
}
const thumb = (frame) => sharp(frame,{raw:{width:W,height:H,channels:3}}).resize(tw,th).raw().toBuffer();
async function sheet(i,frame) {
  const stripe=i%60;
  tiles.push({ input:await thumb(frame),raw:{width:tw,height:th,channels:3},left:stripe%10*(tw+1),top:Math.floor(stripe/10)*(th+1) });
  if (stripe===59 || i===film.done-1) {
    await sharp({create:{width:10*(tw+1)-1,height:6*(th+1)-1,channels:3,background:'#101010'}})
      .composite(tiles).jpeg({quality:95,chromaSubsampling:'4:4:4'}).toFile(path.join(out,'s'+String(Math.floor(i/60)).padStart(2,'0')+'.jpg'));
    tiles=[];
  }
}
for (let i=0;i<film.done;i++) {
  const c=track[i],p=track[i-1];
  if(c[0]!==i || !c.every((e,j)=>j===5||j===6||j===15||Number.isFinite(e))) throw new Error('Bad track at '+i);
  const source=sharp(path.join(dir,file(i)));
  const size=await source.metadata();
  if(size.width!==film.width||size.height!==film.height) throw new Error('Bad picture size '+i);
  const frame=await source.resize(W,H).toColourspace('srgb').removeAlpha().raw().toBuffer();
  await sheet(i,frame);
  if (last) {
    if (Math.abs(c[1]-p[1]-1/film.rate)>1e-5) jumps.push(i);
    if (c[5]!==p[5] || c[6]!==p[6] || c[15]!==p[15]) cuts.push([i,c[1],c[2],c[5],c[6],c[15]??'game']);
    // Δ at fixed screen coordinates. Compare the middle frame to both
    // neighbours. Count a flash only if the two neighbours agree closely.
    let sad=0, signed=0, large=0, flashed=0, bx=0, by=0, peak=0;
    const zones = new Uint16Array(16*9);
    for(let j=0;j<frame.length;j+=3) {
      const a=frame[j]-last[j],b=frame[j+1]-last[j+1],d=frame[j+2]-last[j+2];
      const diff=Math.abs(a)+Math.abs(b)+Math.abs(d);
      sad+=diff;
      signed+=.2126*a+.7152*b+.0722*d;
      if (diff<=144) continue;
      large++;
      if (prior && Math.abs(frame[j]-prior[j])+Math.abs(frame[j+1]-prior[j+1])+Math.abs(frame[j+2]-prior[j+2])<36){
        flashed++;
        const x=Math.floor(j/3%W/30),y=Math.floor(j/3/W/30);
        const n=++zones[y*16+x];
        if(n>peak) {peak=n;bx=x*120;by=y*120;}
      }
    }
    if(!sad) frozen.push(i);
    changes.push({ i,time:c[1],m:c[2],mode:c[5],delta:sad/frame.length,large,exposure:Math.abs(signed/(W*H)),
      flashAt:i-1,flashed,peak,bx,by,motion:Math.hypot(c[7]-p[7],c[8]-p[8],c[9]-p[9]),
      degrees:rotation(c,p),fov:Math.abs(c[14]-p[14]),course:c[2]-p[2],height:Math.abs(c[4]-p[4]) });
  }
  prior=last;
  last=frame;
}
const linked=(i)=>'['+i+'](../'+file(i).replaceAll('\\','/')+')';
const lines=['# Film checks on '+args.name,'',film.revision+', '+film.done+' of '+film.count+' frames at 60 Hz. All '+film.width+'×'+film.height+' source frames read. Changes compared at 480×270. Contact sheets run left to right, ten frames per row, one second per page.','',
  'Track time steps outside tolerance '+jumps.length+'. Unchanged small images '+frozen.length+'.',
  'Repeated frame indices '+(frozen.join(', ')||'none')+'. Track discontinuities '+(jumps.join(', ')||'none')+'.',
  'Scores locate candidates for inspection. Motion, highlights and cut edges can trigger the same signals as defects. A flash is a pixel with a large excursion and two similar neighbours in time. Its box is the 120×120 source area with the highest count.',''];
for (const key of ['delta','large','exposure','flashed','peak','motion','degrees','fov','height']) {
  const selected=[];
  for(const d of [...changes].sort((a,b)=>b[key]-a[key])) {
    if (d[key]===0||selected.length===5) break;
    const flash=key==='flashed'||key==='peak', i=flash?d.flashAt:d.i;
    if(selected.some((e)=>Math.abs(e-i)<10)) continue;
    selected.push(i);
    lines.push('| '+key+' | '+linked(i)+' | '+track[i][2].toFixed(2)+' | '+d[key].toFixed(4)+' | '+(flash?d.bx+', '+d.by:'')+' |');
  }
}
lines.splice(8,0,'| Signal | Frame | m | Value | Top left |','|---|---:|---:|---:|---|');
lines.push('','## State changes','',...cuts.map(([i,t,m,mode,phase,lens])=>'- '+linked(i)+' at '+t.toFixed(3)+' s, '+m.toFixed(2)+' m, '+mode+' '+phase+' '+lens),'','## Sheets','');
for (let i=0;i<film.done;i+=60) lines.push('- ['+i+' through '+Math.min(film.done-1,i+59)+'](s'+String(Math.floor(i/60)).padStart(2,'0')+'.jpg)');
save(path.join(out,'screen.json'),{revision:film.revision,count:film.done,jumps,frozen,cuts,seams:film.seams,events,changes});
fs.writeFileSync(path.join(out,'SCREEN.md'),lines.join('\n')+'\n');
console.log({frames:film.done,jumps:jumps.length,frozen:frozen.length,cuts:cuts.length,out});
