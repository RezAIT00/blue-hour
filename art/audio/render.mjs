// Node >=23.6. Same DSP as the live AudioWorklet. A log includes the
// interpolated picture times, which can advance more slowly than real time.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Mixer } from '../../src/audio/mixer.ts';

export const sr = 48000;
export const names = ['turbine', 'space', 'street', 'steps', 'music', 'hazards', 'pickups'];
export function render({ version, fps, trim = 0, frames, events }, solo = 'mix', tracks, film) {
  if (version !== 1 || !frames?.length || !Array.isArray(events) || !(fps > 0 && fps <= 240) ||
      !Number.isInteger(trim) || trim < 0 || trim >= frames.length) throw Error('Invalid BLUE HOUR take');
  const count = Math.round(frames.length * sr / fps), skip = Math.round(trim * sr / fps);
  const mix = new Mixer(sr, frames[0]);
  mix.solo = solo;
  mix.streetStart = !film && events.some(e => e.type === 'runStarted' && e.time < .05) &&
    frames[0].time < .05 && frames.length >= fps && frames.slice(0, fps).every(s => s.flying && s.thrust < .01);
  // A ten second insert might have minutes of preroll. Keep the effects'
  // history but discard those samples before allocating eight full buses.
  // Standalone stem renders retain their old block boundaries.
  const start = film ? skip : 0, size = count - start;
  const scratchL = new Float32Array(128), scratchR = new Float32Array(128);
  if (tracks) {
    for (const name of names) tracks[name] = [new Float32Array(size), new Float32Array(size)];
  }
  const L = new Float32Array(size), R = new Float32Array(size);
  const centre = j => (j + .5) * sr / fps;
  for (let i = 0; i < frames.length; i++) {
    const t = frames[i].time;
    if (!Number.isFinite(t) || (i && (t < frames[i - 1].time || frames[i].seed !== frames[0].seed)))
      throw Error('Run changed or bad timestamp at picture ' + i);
  }
  // Event time is simulation time. Map it between the surrounding pictures
  // before trimming preroll. Do not squeeze the first impact into the first
  // frame when a take begins after a skip.
  let index = 0;
  const samples = events.map(({ time }, i) => {
    if (!Number.isFinite(time) || (i && time < events[i - 1].time)) throw Error('Invalid event time ' + i);
    while (index < frames.length && frames[index].time < time) index++;
    if (!index) return Math.round(centre(0) + sr * (time - frames[0].time));
    const prev = frames[index - 1].time;
    const span = index < frames.length ? frames[index].time - prev : 1 / fps;
    return Math.round(centre(index - 1 + (time - prev) / span));
  });
  let frame = 0, event = 0, at = 0;
  while (event < samples.length && samples[event] < 0) event++;
  while (at < count) {
    if (at === start) mix.print = tracks;
    if (film && at === skip) mix.score = film.score;
    while (frame < frames.length && Math.round(centre(frame)) <= at) mix.frame(frames[frame++]);
    while (event < samples.length && samples[event] <= at) {
      if (film && at >= skip) film.cue(events[event], at - skip);
      mix.event(events[event++]);
    }
    const next = Math.min(count, at + 128, frame < frames.length ? Math.round(centre(frame)) : count,
      samples[event] ?? count, film && at < skip ? skip : count);
    if (at < start) mix.process(scratchL, scratchR, 0, next - at);
    else mix.process(L, R, at - start, next - at);
    at = next;
  }
  if (tracks && !film && skip) for (const name of names)
    tracks[name] = tracks[name].map(c => c.subarray(skip));
  return [L.subarray(skip-start), R.subarray(skip-start)];
}
export function wav([L, R]) {
  const buf = Buffer.alloc(44 + L.length * 6);
  buf.write('RIFF'); buf.writeUInt32LE(buf.length - 8, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 6, 28); buf.writeUInt16LE(6, 32); buf.writeUInt16LE(24, 34);
  buf.write('data', 36); buf.writeUInt32LE(buf.length - 44, 40);
  for (let i = 0; i < L.length; i++) {
    const edge = Math.min(1, i / (sr * .004), (L.length - 1 - i) / (sr * .021));
    if (!Number.isFinite(L[i] + R[i]) || Math.max(Math.abs(L[i]), Math.abs(R[i])) > 1) throw Error('Invalid sample ' + i);
    buf.writeIntLE(Math.round(L[i] * 8388607 * edge), 44 + i * 6, 3);
    buf.writeIntLE(Math.round(R[i] * 8388607 * edge), 47 + i * 6, 3);
  }
  return buf;
}
export function write(path, samples) {
  const buf = wav(samples), L = samples[0];
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, buf);
  console.log(path, L.length, 'stereo frames', L.length / sr, 's');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , take, path, ...args] = process.argv;
  if (!take || !path?.endsWith('.wav')) throw Error('node art/audio/render.mjs take.json mix.wav [--stems]');
  const data = JSON.parse(readFileSync(take, 'utf8'));
  // Only shorter takes hold all seven buses in RAM. Keep the previous
  // serial path for films whose uncompressed tracks would exceed 512 MiB.
  const stems = args.includes('--stems');
  const tracks = stems && data.frames.length / data.fps * sr * 8 * (1 + names.length) < 512 * 1024 ** 2 ? {} : null;
  write(path, render(data, 'mix', tracks));
  if (stems) for (const name of names)
    write(path.replace(/\.wav$/, '.' + name + '.wav'), tracks?.[name] ?? render(data, name));
}
