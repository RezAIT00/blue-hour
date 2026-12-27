// Original wet enamel tile, signwriter's transfer and a small normal mip chain for first paint.
// Run under gpu-turns. The 2k pine surface is exchanged by the asset streamer after the title.
import sharp from 'sharp';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const dir='out/S3/maps/';
fs.mkdirSync(dir,{recursive:true});
sharp.concurrency(2);
let seed=93213209;
const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const clamp=x=>Math.max(0,Math.min(255,Math.round(x)));
const file=(name)=>dir+name+'.png';
function encode(name,preset) {
  const child=spawnSync(process.execPath,['tools/ktx.mjs','--preset',preset,'--out','public/machines',file(name)],{stdio:'inherit',windowsHide:true});
  if(child.status)throw Error('KTX: '+name);
}

async function rain() {
  const side=1024, grid=new Float32Array(side*side), idx=(x,y)=>((y+side)&1023)*side+((x+side)&1023);
  function bead(cx,cy,rad,len,h) {
    const w=rad+2, hh=rad*len+2,phi=rand()-.5;
    for(let y=Math.floor(cy-hh);y<cy+hh;y++)for(let x=Math.floor(cx-w);x<cx+w;x++){
      const t=(y-cy)/(rad*len),u=(x-cx)/(rad*(1+t*.07))+.13*Math.sin(t+phi);
      const d=1-u*u-t*t;
      if(d>0){
        const i=idx(x,y);
        grid[i]=Math.max(grid[i],h*Math.sqrt(d));
      }
    }
  }
  // Uneven density, round held drops and sparse long runs ending at a fat bead.
  for(let i=0;i<2780;i++){
    const x=rand()*side,y=rand()*side;
    const size=.82+3.15*rand()**4;
    if(Math.sin(y*.018+x*.013)+Math.sin(y*.032-x*.017)>1.26 && rand()<.87)continue;
    bead(x,y,size,1+rand()**5*.71,.11+size*.49);
    if(i%19===0){
      const len=13+rand()**2*206,dx=rand()-.5,r=.54+rand()*.72;
      for(let t=0;t<=len;t+=.67){
        bead(x+t*dx*.045+Math.sin(t*.087)*.55+Math.sin(t*.029)*1.02,y-t,r+.11*rand(),1.62,.218*(1-t/len)**.42);
      }
    }
  }
  const bytes=Buffer.alloc(3*grid.length);
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const i=idx(x,y),nx=grid[idx(x-1,y)]-grid[idx(x+1,y)],ny=grid[idx(x,y+1)]-grid[idx(x,y-1)];
    const n=Math.hypot(nx,ny,1.08);
    bytes[3*i]=clamp(127.5+127.5*nx/n);bytes[3*i+1]=clamp(127.5+127.5*ny/n);bytes[3*i+2]=clamp(127.5+137.7/n);
  }
  await sharp(bytes,{raw:{width:side,height:side,channels:3}}).png().toFile(file('rain_n'));
  encode('rain_n','normal');
}
async function transfer(){
  // Cut vinyl from a local scenic workshop. The lift and two battens form the bird's wing.
  const svg=Buffer.from(`<svg width="1024" height="320" viewBox="0 0 1024 320" xmlns="http://www.w3.org/2000/svg">
    <g fill="#172c2d">
      <path d="M30 68 H182 L223 112 H62 Z M65 127 H217 L177 165 H95 Z M104 180 H167 L137 221 Z"/>
      <path fill="#be5619" d="M185 124L227 116L197 153L146 252L139 222Z"/>
      <g font-family="Arial, sans-serif" font-weight="900">
        <text x="250" y="150" font-size="105" textLength="728" lengthAdjust="spacingAndGlyphs">BRASSFINCH</text>
        <text x="256" y="220" font-size="45" letter-spacing="12" textLength="713" lengthAdjust="spacingAndGlyphs">SCENIC WORKSHOP</text>
      </g>
      <path fill="#c06730" d="M256 240H976V250H256Z"/>
    </g></svg>`);
  const pixels=await sharp(svg).ensureAlpha().raw().toBuffer();
  for(let i=0;i<pixels.length;i+=4){
    const x=i/4%1024,y=Math.floor(i/4096);
    const worn=rand()<.021||Math.sin(x*.24+y*.17)+Math.sin(.017*x-.12*y)>.92&&rand()<.056;
    if(worn||Math.abs(y-94-x*.039-.8*Math.sin(x*.09))<.57||Math.abs(y-200+x*.047)<.4)pixels[i+3]=0;
    else if(pixels[i+3])for(let k=0;k<3;k++)pixels[i+k]=clamp(pixels[i+k]+rand()*22);
  }
  await sharp(pixels,{raw:{width:1024,height:320,channels:4}}).png().toFile(file('brassfinch_c'));
  encode('brassfinch_c','color-far');
}
if(!process.argv.includes('--paint-only')) {
  const pine='public/machines/pine_n.ktx2';
  if(fs.statSync(pine).size>1600000)fs.copyFileSync(pine,'public/machines/pine_n.4k.ktx2');
  await sharp(file('pine_n')).resize(1024,768).png().toFile(file('pine_small'));
  const result=spawnSync(process.execPath,['tools/ktx.mjs','--preset','normal','--out',pine,file('pine_small')],{stdio:'inherit',windowsHide:true});
  if(result.status) throw Error('Pine normal');
}
await rain();
await transfer();
await import('./start.mjs');
