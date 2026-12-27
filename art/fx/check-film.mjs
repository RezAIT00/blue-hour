// Check an ordinary and a slowed capture against each other. A small
// difference in the camera or in the pressure would invalidate the pair.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const [normal, slow] = process.argv.slice(2);
const read = (folder) => {
  const dir = path.resolve('out/S4',folder);
  const take = JSON.parse(fs.readFileSync(path.join(dir,'track.json'), 'utf8'));
  assert.deepEqual(take.problems, []);
  assert.deepEqual(take.faults, []);
  const clip = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,r_frame_rate,nb_frames,duration', '-of', 'json',
    path.join(dir, 'stop.mp4')], {encoding:'utf8', windowsHide:true})).streams[0];
  const frames = take.records.stop;
  assert.equal(+clip.nb_frames, frames.length);
  assert.equal(clip.r_frame_rate, '60/1');
  assert.equal(clip.width, take.width);
  assert.equal(clip.height, take.height);
  let stepError = 0, cameraStep = 0;
  for (let i=1;i<frames.length;i++) {
    stepError = Math.max(stepError, Math.abs(frames[i].time-frames[i-1].time-take.dt));
    cameraStep = Math.max(cameraStep, frames[i-1].eye[2]-frames[i].eye[2]);
  }
  assert(stepError < 0.00011, 'time jump');
  assert(cameraStep < take.dt*9.6, 'camera jump on cut');
  console.log(folder,clip, {
    minSole:Math.min(...frames.flatMap(f=>f.sole)),maxDepth:Math.max(...frames.map(f=>f.depth)),
    maxPressure:Math.max(...frames.map(f=>f.pressure)),stepError,cameraStep
  });
  return take;
};
const take = read(normal);
if (slow) {
  const b = read(slow);
  assert.equal(take.inputs,b.inputs);
  assert.equal(take.dt,b.dt*4);
  let compared = 0;
  for (const a of take.records.stop) {
    const match = b.records.stop.find(f=>f.time === a.time);
    if (!match) continue;
    for (const key of ['state','depth','pressure','eye','strike','sole']) assert.deepEqual(match[key],a[key]);
    compared++;
  }
  assert(compared >= Math.min(take.records.stop.length,Math.floor(b.records.stop.length/4)));
  console.log(compared, 'matching frames');
}
