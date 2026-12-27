// Once the eye stops, compare the same patch of road with the end
// frame. The other side of the kerb is the control for lighting,
// antialiasing, compression and small changes in the rest of the street.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

sharp.concurrency(1);
const folder = path.resolve('out/S4', process.argv[2] ?? 'look');
const {records, width, height} = JSON.parse(fs.readFileSync(path.join(folder, 'track.json'), 'utf8'));
const group = records.stop.filter(t=>t.time >= 6.56 && fs.existsSync(path.join(folder,t.file)));
const end = group.at(-1);
if (!end || group.length < 2 || group.some(frame => frame.eye.some((x,i)=>x !== end.eye[i]))) {
  throw Error('Expected at least two frames with a fixed eye.');
}
const boxes = {
  reflection:[0.257,0.817,0.67,0.974], spray:[0.31,0.601,0.81,0.762], control:[0.31,0.215,0.81,0.379],
};
const image = f => sharp(path.join(folder,f.file)).greyscale().raw().toBuffer();
const reference = await image(end);
const results = [];
let previous;
for (const frame of group) {
  const now = await image(frame);
  const stat = {time:frame.time};
  for (const [name, [left,top,right,bottom]] of Object.entries(boxes)) {
    let mean=0, delta=0, moving=0, between=0, count=0;
    for (let y=Math.floor(top*height); y<bottom*height; y++) for (let x=Math.floor(left*width); x<right*width; x++) {
      const i = y*width+x, change = Math.abs(now[i]-reference[i]);
      mean+=now[i]; delta+=change; moving+=Number(change>16); count++;
      if (previous) between+=Math.abs(now[i]-previous[i]);
    }
    stat[name] = {luma:mean/count, error:delta/count, affected:moving/count, step:between/count};
  }
  previous = now;
  results.push(stat);
}
const sample=results.filter((_,i)=>i%Math.max(1,Math.round(0.1/(results[1].time-results[0].time)))===0);
console.table(sample.map(r=>({time:r.time, vsEnd:+r.reflection.error.toFixed(2), area:+r.reflection.affected.toFixed(3),
  vsPrev:+r.reflection.step.toFixed(2), flying:+r.spray.error.toFixed(2), control:+r.control.error.toFixed(2)})));
fs.writeFileSync(path.join(folder,'settle.json'),JSON.stringify({boxes,reference:end.file,results},null,2));
