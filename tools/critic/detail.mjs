// Extract native stills or pixel crops from a reviewed local reel.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../lib/args.mjs';
import { named, read, command } from './site.mjs';
import sharp from 'sharp';
const args=parseArgs(process.argv.slice(2));
const dir=named('film',args.name), film=read(path.join(dir,'film.json'));
const picks=String(args.frames).split(',').map(Number);
const frames=[...new Set(picks)].sort((a,b)=>a-b);
const target=named('',args.name), sub=path.join(target,'crops');
if(!film.clips || !frames.length || frames.some(i=>!Number.isInteger(i)||i<0||i>=film.count)) throw new Error('Invalid frame selection');
fs.mkdirSync(sub,{recursive:true});
const file=n=>path.join(target,'f'+n+'.png');
const missing=frames.filter(n=>!fs.existsSync(file(n)));
if(missing.length) {
  const select=missing.map(n=>'eq(n,'+n+')').join('+');
  command('ffmpeg',['-hide_banner','-v','error','-y','-threads','3','-i',path.join(dir,args.name+'.mp4'),
    '-an','-vf',"select='"+select+"',scale=in_color_matrix=bt709:in_range=limited:out_range=full,format=rgb24",'-fps_mode','passthrough','-threads','2',
    '-start_number','0',path.join(target,'native-%04d.png')],60000);
  for(const [i,n] of missing.entries()) fs.renameSync(path.join(target,'native-'+String(i).padStart(4,'0')+'.png'),file(n));
}
if(args.crops) {
  for(const [label,list] of Object.entries(read(args.crops))) {
    if(!/^[a-z0-9-]+$/i.test(label)) throw new Error('Invalid label');
    const layers=[];
    let x=0,h=0;
    for(const [n,left,top,width,height] of list) {
      if(!frames.includes(n)) throw new Error('Add frame to --frames');
      const input=await sharp(file(n)).extract({left,top,width,height}).png().toBuffer();
      layers.push({input,left:x,top:0});
      x+=width+2;
      h=Math.max(h,height);
    }
    await sharp({create:{width:x-2,height:h,channels:3,background:'#101218'}}).composite(layers).png().toFile(path.join(sub,label+'.png'));
  }
}
console.log(target,frames);
