// node art/fx/check-legs.mjs leg01
// Both lenses share exactly one game timeline. Check each frame, including
// those streamed straight to the encoder. Get the colour range at the
// middle of both thighs in the original stills for the review.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';

sharp.concurrency(1);
const root = path.resolve('out/S4', process.argv[2]);
const t = JSON.parse(readFileSync(path.join(root,'track.json'),'utf8'));
assert.deepEqual(t.problems, []);
assert.deepEqual(t.faults, []);
assert.equal(t.from, 6.3);
assert.equal(t.to, 6.8);
assert.equal(t.dt, 1/240);
const {stop,game} = t.records;
assert.equal(stop.length, 121);
assert.equal(game.length, stop.length);
for (let i=0;i<stop.length;i++) {
  assert(Math.abs(stop[i].time - (6.3+i/240)) <= 0.000051);
  for (const key of ['time','state','sole','depth','strike','pressure','returnWave','waterTime']) {
    assert.deepEqual(stop[i][key],game[i][key], 'frame '+i+', '+key);
  }
}
console.log(t.main, stop.length, 'matching game states');
for (const [view, frames] of Object.entries(t.records)) {
  const clip = JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0',
    '-show_entries','stream=width,height,r_frame_rate,nb_frames,duration','-of','json',
    path.join(root,view+'.mp4')], {encoding:'utf8',windowsHide:true})).streams[0];
  assert.equal(+clip.nb_frames, frames.length);
  assert.equal(clip.r_frame_rate,'60/1');
  assert.equal(clip.width,t.width);
  assert.equal(clip.height,t.height);
  const measured = frames.slice(1).map((f,i) => ({
    time:f.time, delta:Math.hypot(...f.eye.map((v,k) => v-frames[i].eye[k])), ...f.change,
  }));
  const worst = key => measured.reduce((a,b)=>a[key] >= b[key]?a:b);
  const largestStep = worst('delta');
  assert(largestStep.delta<0.085,'camera moved more than 8.5 cm in one step');
  console.log(view,clip,'longest camera step',largestStep);
  if (measured.every(n=>n.mean!==undefined)) {
    assert(measured.every(n=>n.mean>0),'repeated picture');
    console.log('largest mean pixel change',worst('mean'),'most large changes',worst('jumped'));
  }
  for (const frame of [frames[36],frames[84]]) {
    const img = await sharp(path.join(root,frame.file)).greyscale().raw().toBuffer();
    if (!frame.legs) continue;
    for (const knee of ['kneeLeft','kneeRight']) {
      const at = i=>frame.legs.pelvis[i]*0.31+frame.legs[knee][i]*0.69;
      const x = Math.round(at(0)*t.width), y = Math.round(at(1)*t.height);
      if (x<6 || x>=t.width-6 || y<6 || y>=t.height-6) continue;
      const samples = [];
      for (let a=-6;a<=6;a++) for(let b=-6;b<=6;b++) samples.push(img[(y+a)*t.width+x+b]);
      samples.sort((a,b)=>a-b);
      console.log(frame.file,knee,'thigh centre',x,y,'min/median/max',samples[0],samples[84],samples[168]);
    }
  }
}
