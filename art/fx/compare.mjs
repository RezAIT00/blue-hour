// The reference stays local to the reviewer. All the frames come from
// art/fx/skim.mjs. Compare the rise, the opening and the return in order.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
sharp.concurrency(2);
const base = path.resolve('out/S4');
const [first, ...passes] = process.argv.slice(2);
const runs = [first, ...passes];
const w = 774, h = 390;
const ref = await sharp(path.join(base, 'ref/puddle-scale.jpg')).extract({left:214,top:83,width:w,height:h+100})
  .resize(w,h,{fit:'cover',position:'bottom'}).png().toBuffer();
const data = runs.map(name => JSON.parse(fs.readFileSync(path.join(base, name, 'track.json'), 'utf-8')));
const times = [6.35,6.6,7.1], layers = [];
for (let row = 0; row < times.length; row++) {
  const y = row * (h+3);
  if (row === 0) layers.push({input:ref,left:0,top:y});
  for (let i = 0; i < runs.length; i++) {
    const {records, width} = data[i], file = records.stop.find(r=>Math.abs(r.time-times[row])<0.0001)?.file;
    if (!file) throw Error('Missing shot ' + times[row]);
    const scale = width / 1920;
    const view = await sharp(path.join(base,runs[i],file)).extract({
      left:Math.round((row === 0 ? 608 : 540)*scale),top:Math.round((row === 2 ? 690 : 570)*scale),
      width:Math.round(w*scale),height:Math.round(h*scale)
    }).resize(w,h).png().toBuffer();
    layers.push({input:view,top:y,left:(i+1)*(w+3)});
  }
}
const size = {width:(runs.length+1)*(w+3)-3,height:(h+3)*3-3,channels:3,background:'#121212'};
const name = path.join(base,'ref',runs.join('-')+'-comparison.png');
await sharp({create:size}).composite(layers).toFile(name);
console.log(name);
