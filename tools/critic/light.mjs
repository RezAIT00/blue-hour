// node tools/critic/light.mjs --name 0215
// areas.json rows are [still, comparison group, description, left, top, w, h].
// Choose visible glass away from frames, sky and exposed bulbs. Only compare
// peers in the same picture. Other groups can sample doors or speculars.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parseArgs } from '../lib/args.mjs';
import { named,read,save } from './site.mjs';

const dir=named('',parseArgs(process.argv.slice(2)).name);
const at=(file)=>path.join(dir,file);
const values=read(at('areas.json'));
const linear=Array.from({length:256},(_,i)=>{
  const c=i/255;
  return c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
});
const patches=[], groups=new Map();
sharp.concurrency(2);
for(const [shot,group,label,left,top,width,height] of values){
  if (!/^[a-z0-9_-]+$/i.test(shot)) throw new Error('Expected a still name');
  const pixels=await sharp(at(shot+'.png')).extract({left,top,width,height}).toColourspace('srgb').removeAlpha().raw().toBuffer();
  const y=[];
  let clipped=0;
  for(let i=0;i<pixels.length;i+=3) {
    const [r,g,b]=pixels.subarray(i,i+3);
    y.push(.2126*linear[r]+.7152*linear[g]+.0722*linear[b]);
    if(Math.min(r,g,b)>=250) clipped++;
  }
  y.sort((a,b)=>a-b);
  const q=(f)=>y[Math.floor(f*(y.length-1))];
  const median=(y[(y.length-1)>>1]+y[y.length>>1])/2;
  const patch={shot,group,label,left,top,width,height,median,p10:q(.1),p90:q(.9),clipped,n:y.length};
  patches.push(patch);
  const k=shot+' / '+group;
  if(!groups.has(k)) groups.set(k,[]);
  groups.get(k).push(patch);
}
const ratios=[];
for(const [name,peers] of groups) {
  if(peers.length<2) continue;
  const sorted=peers.sort((a,b)=>a.median-b.median);
  const low=sorted[0], high=sorted.at(-1);
  ratios.push({name,low:low.label,high:high.label,ratio:low.median>0 ? high.median/low.median : null});
}
const lines=['# Display luminance checks','',
  'Median relative Y on the final sRGB pixels after undoing the transfer curve. White is 1.0. The samples are hand-selected. They measure local contrast after processing, and cannot tell us physical source or room brightness.','',
  ...ratios.map(({name,low,high,ratio})=>'- '+name+' — '+high+' / '+low+' = '+(ratio===null?'undefined':ratio.toFixed(2)+'×')),
  '', '| Frame | Region | left,top w×h | Y10 | Median Y | Y90 | All channels ≥250 |',
  '|---|---|---|---:|---:|---:|---:|'];
for(const p of patches) lines.push('| '+['['+p.shot+']('+p.shot+'.png)',p.group+' / '+p.label,p.left+','+p.top+' '+p.width+'×'+p.height,...[p.p10,p.median,p.p90].map((v)=>v.toFixed(5)),p.clipped+'/'+p.n].join(' | ')+' |');
save(at('light.json'),{ratios,patches});
fs.writeFileSync(at('LIGHT.md'),lines.join('\n')+'\n');
console.log(lines.slice(4,4+ratios.length).join('\n'));
