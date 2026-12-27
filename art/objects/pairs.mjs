// View licensed local references beside game crops at the same physical
// scale in the image. Never used by the build or the asset exporters.
import sharp from 'sharp';
import assert from 'node:assert/strict';
const stamp=process.argv[2];
assert(/^[a-zA-Z0-9_-]+$/.test(stamp||''));
const dir='out/S2/'+stamp+'/';
const width=744,height=838;
async function frame(path,[x,y,scale]){
  const pic=sharp(path),{width:w,height:h}=await pic.metadata();
  const cutW=Math.round(w*scale),cutH=Math.round(cutW*height/width);
  const left=Math.round(x*w-cutW/2),top=Math.round(y*h-cutH/2);
  const r=Math.max(0,left+cutW-w),b=Math.max(0,top+cutH-h);
  const l=Math.max(0,-left),t=Math.max(0,-top);
  return sharp(await pic.extract({left:left+l,top:top+t,width:cutW-l-r,height:cutH-t-b})
    .extend({left:l,right:r,top:t,bottom:b,background:'#191b1d'}).png().toBuffer())
    .resize(width,height).png().toBuffer();
}
for(const [ref,shot,photograph,game] of [
  ['post','Letters',[.48,.51,.924],[.5,.5,.55]],
  ['news','News',[.532,.492,.622],[.499,.52,.621]],
  ['bike','Messenger',[.5,.449,1.062],[.5,.5,.827]],
  ['cart','Vendor',[.497,.57,1.16],[.5,.48,.548]],
]){
  if(process.argv[3] && !process.argv[3].split(',').includes(ref))continue;
  const strip=sharp({create:{width:2*width+6,height,channels:3,background:'#151515'}});
  await strip.composite([{input:await frame('out/S2/ref/'+ref+'.jpg',photograph),left:0,top:0},
    {input:await frame(dir+'yard'+shot+'.png',game),left:width+6,top:0}]).png().toFile(dir+ref+'-pair.png');
}
