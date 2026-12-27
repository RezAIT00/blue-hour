// Compare only. The original reference and all comparisons stay under out/.
import sharp from 'sharp';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const key=process.argv[2];
assert(/^[a-zA-Z0-9_-]+$/.test(key??''));
const folder='out/S2/'+key+'/';
const spec=JSON.parse(readFileSync('tools/critic/controls.json')).wet;
const ref=await sharp('out/critic/ref/'+spec.source)
  .extract({left:0,top:spec.top,width:1920,height:1080}).png().toBuffer();
const game=folder+'mailWet.png',old='out/O3/e3/wet.png';
const cells=[];
for(const [i,source] of [ref,game].entries()){
  const input=await sharp(source).resize(960,540).png().toBuffer();
  cells.push({input,left:i*964,top:0});
}
for(const [i,source] of [old,game].entries()){
  const rect={left:1130,top:535,width:790,height:545};
  const input=await sharp(source).extract(rect).png().toBuffer();
  cells.push({input,left:i*964,top:544});
  const street=await sharp(source).extract({left:374,top:171,width:168,height:545}).png().toBuffer();
  cells.push({input:street,left:i*964+792,top:544});
}
await sharp({create:{width:1924,height:1089,channels:3,background:'#1f1f1f'}})
  .composite(cells).png().toFile(folder+'wet-pair.png');

// The street reference shows the pavement and cars, no post box. Compare the
// construction separately to Connor Williams's photograph of a blue box.
const side=await sharp(folder+'yardMailMetre.png').resize(900,560).png().toBuffer();
const box=await sharp('out/S2/ref/post.jpg').resize(740,1124,{fit:'cover',position:'centre'}).png().toBuffer();
const face=await sharp(folder+'yardLetters.png').resize(900,560).png().toBuffer();
await sharp({create:{width:1644,height:1124,channels:3,background:'#1f1f1f'}})
  .composite([{input:box,left:0,top:0},{input:face,left:744,top:0},{input:side,left:744,top:564}])
  .png().toFile(folder+'box-pair.png');
