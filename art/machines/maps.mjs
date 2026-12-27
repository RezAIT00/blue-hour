// D. Savva's CC0 wood_table_{diff,nor_gl}_2k.jpg from polyhaven.com/a/wood_table.
// Save those two maps as out/downloads/S3-pine/{diff,nor_gl}.jpg and run node art/machines/maps.mjs.
// Run weather.mjs after encoding this atlas to split the pine normal into its launch and streamed copies.
// Keep one run of grain per board. A different length and cross section is picked for each in cargo.mjs.
import sharp from 'sharp';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
sharp.concurrency(2);
const out='out/S3/maps';
fs.mkdirSync(out,{recursive:true});
let seed = 3711;
function noise() {seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
const maps = [];
async function pack(name, data, width, height, profile='color-hero') {
  // Keep the noise stream shared with a full run when only re-encoding the straps.
  if(process.argv.includes('--webbing-only') && name!=='lash_c')return;
  const file = out+'/'+name+'.png';
  await sharp(data,{raw:{width,height,channels:3}}).png().toFile(file);
  maps.push([profile,file]);
}
const clamp = x => Math.min(255,Math.max(0,Math.round(x)));
const widths = [[126,315],[366,536],[586,752],[797,969],[1022,1179],[1210,1392],[1462,1614],[1663,1820]];
const width = 2048, height = 1536, size = width*height;
const color=Buffer.alloc(size*3), normal=Buffer.alloc(size*3);
const src = 'out/downloads/S3-pine/';
const get=async(name) => sharp(src+name+'.jpg').removeAlpha().raw().toBuffer();
const base=await get('diff'), nor=await get('nor_gl');
const fibres = Array.from({length:width},()=> noise() - 0.5);
for(let y=0;y<height;y++) {
  const strip=Math.floor(y/192), [y0,y1]=widths[strip];
  const row=Math.round(y0+(y1-y0)*(y%192)/191);
  const wash=4*(noise()-0.5);
  for(let x=0;x<width;x++) {
    const i=(y*width+x)*3, off=(row*width+x)*3;
    const r=base[off],g=base[off+1],b=base[off+2], grey=(r+2*g+b)/4;
    // Lift the dark finish towards raw sawn pine. Leave the dark pits, saw scars and knots.
    const p=Math.min(1,grey/72), w=wash+7*(noise()-0.5) + 4*fibres[x];
    color[i]=clamp(106 + .51*r + .15*grey + p*21+w);
    color[i+1]=clamp(89 + .67*g + .12*grey + p*25+w);
    color[i+2]=clamp(72 + .65*b + .17*grey + p*24+w);
    normal[i]=clamp(127.5+(nor[off]-127.5)*.71+4*(noise()-.5));
    normal[i+1]=clamp(127.5+(nor[off+1]-127.5)*.72+5*(noise()-.5));
    normal[i+2]=clamp(255 - (255-nor[off+2])*.52);
  }
}
await pack('pine_c',color,width,height,'color-far');
await pack('pine_n',normal,width,height,'normal');

// Outer selvedge, twin tracers on each edge, oil streaks and a woven herringbone. Measured across the web, never a view-space stripe.
const cloth=Buffer.alloc(256*1024*3);
const warp=Array.from({length:128},()=>noise()-.5);
for(let y=0;y<1024;y++) {
  const weft=12*(noise()-.5);
  for(let x=0;x<256;x++) {
    const d=Math.min(x,255-x), i=(y*256+x)*3;
    // White lifting tape. Two orange tracer yarns and a dark bound edge.
    const dye=d<5?[94,47,24]:d<9?[231,100,26]:(d>=15&&d<20 || d>=25&&d<28)?[194,65,13]:[248,252,255];
    let light=.98+.075*Math.sin((y+Math.abs(x-128))*.93)+.14*warp[x>>1]+.08*(noise()-.5);
    for (const [cx,cy,r] of [[200,800,63],[116,965,86],[8,340,52],[208,303,41],[19,97,42]]) {
      const dy=Math.abs(y-cy);
      const t=Math.exp(-Math.pow((x-cx)/r,2)*3-Math.pow(Math.min(dy,1024-dy)/r,2));
      light-=t*(.21+noise()*.2);
    }
    for(let k=0;k<3;k++) cloth[i+k]=clamp(dye[k]*light+weft);
  }
}
await pack('lash_c',cloth,256,1024);

// Original dispatch tags and handling marks, no carrier logo, address, real tracking number or barcode.
const stripes=Array.from({length:97},(_,i)=>'<rect x="'+(26+4.67*i)+'" y="139" width="'+(1+Math.floor(noise()*3))+'" height="48"/>').join('');
const ink=Buffer.from(`<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
<rect width="512" height="512" fill="#fff2d6"/>
<g fill="#211e19" font-family="Arial, sans-serif" font-weight="bold">
<rect x="14" y="14" width="484" height="224" fill="none" stroke="#211e19" stroke-width="4"/>
<rect x="25" y="25" width="142" height="100"/>
<text x="35" y="99" font-size="69" fill="#fff2d6">N.3</text>
<text x="185" y="54" font-size="30">LOCAL FREIGHT</text>
<text x="185" y="101" font-size="46">DOCK 17</text>
<text x="187" y="124" font-size="17" letter-spacing="5">VIA  /  MANHATTAN</text>
${stripes}
<text x="24" y="218" font-size="20" letter-spacing="4.4">36 972   041   5</text>
<text x="347" y="219" font-size="25">02 / 02</text>
<rect x="0" y="256" width="512" height="256" fill="#e1b888"/>
<g transform="translate(15 271)"><rect width="222" height="222" rx="6" fill="none" stroke="#302a21" stroke-width="9"/>
<path d="M30 90L70 25L110 90H83V167H57V90Z M115 90L155 25L195 90H168V167H142V90Z M31 182H195V196H31Z"/></g>
<g transform="translate(269 271)"><rect width="222" height="222" rx="6" fill="none" stroke="#302a21" stroke-width="9"/>
<path d="M32 105 Q52 2 110 38 Q172 14 195 105 Q170 88 154 108 Q130 90 110 108 Q88 92 67 108 Q51 89 32 105Z M103 101 H117 V169 A29 29 0 0 1 59 169 H73 A15 15 0 0 0 103 169Z"/>
<path stroke="#211e19" stroke-width="6" d="M44 27L33 51M80 13L73 31M181 16L172 34M208 44L198 66"/></g>
</g></svg>`);
const tag=await sharp(ink).removeAlpha().raw().toBuffer();
for(let i=0;i<512*512;i++) {
  const x=i%512,y=i>>9;
  const t=9*(noise()-.5)+Math.sin(y*1.07)*5 + 4*Math.sin(x*.012+y*.064);
  const lost=y>256 && noise()<.075;
  for(let k=0;k<3;k++) tag[3*i+k]=clamp((lost?[220,179,134][k]:tag[3*i+k])+t);
}
await pack('dispatch_c',tag,512,512);
for(const [profile,file] of maps) {
  const r=spawnSync(process.execPath,['tools/ktx.mjs','--preset',profile,'--out','public/machines',file],{stdio:'inherit',windowsHide:true});
  if(r.status) process.exit(r.status);
}
