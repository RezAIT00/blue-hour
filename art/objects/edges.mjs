// Comparisons only. Actual game frame at 1:1. The third column is a
// photograph of the objects in daylight, with its own viewpoint and scale.
import sharp from 'sharp';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const key=process.argv[2];
assert(/^[a-zA-Z0-9_-]+$/.test(key||''));
const before='out/S2/edgesBefore/',after='out/S2/'+key+'/';
const read=path=>JSON.parse(fs.readFileSync(path+'path.json'));
const a=read(before),b=read(after);
assert.equal(a.inputs,b.inputs,'Use the original inputs');
const w=544,h=396,cols=[];
let row=0;
for(const [frame,x,y,reference] of [[118,1376,684,'bike'],[205,1157,684,'cart'],[344,0,684,'bike']]){
  for(const [col,path] of [before,after].entries()){
    const d0=a.rows.find(s=>s.frame===frame),d1=b.rows.find(s=>s.frame===frame);
    assert(Math.abs(d0.distance-d1.distance)<.1);
    const tile=await sharp(path+'at'+frame+'.png').extract({left:x,top:y,width:w,height:h}).png().toBuffer();
    cols.push({input:tile,left:col*(w+4),top:row*(h+4)});
  }
  const tile=await sharp('out/S2/ref/'+reference+'.jpg').resize(w,h,{fit:'contain',background:'#191b1d'}).png().toBuffer();
  cols.push({input:tile,left:2*(w+4),top:row*(h+4)});
  row++;
}
await sharp({create:{width:w*3+8,height:row*(h+4)-4,channels:3,background:'#101214'}})
  .composite(cols).png().toFile(after+'comparison.png');

if(b.rows.some(row=>row.frame===115)){
  const tags=[];
  for(const [i,n] of [113,115,117].entries()){
    const file=String(n).padStart(6,'0')+'.jpg';
    for(const [j,path] of ['out/critic/film/g1-final-3/frames/'+file,after+'at'+n+'.png'].entries()){
      const input=await sharp(path).extract({left:898,top:369,width:464,height:422}).png().toBuffer();
      tags.push({input,left:i*468,top:j*426});
    }
  }
  await sharp({create:{width:1400,height:848,channels:3,background:'#141414'}})
    .composite(tags).png().toFile(after+'checks.png');
}
