// node tools/critic/film.mjs --name g1 --seconds 20 [--seed 1] [--from 0] [--audio | --reuse-mix <take>] [--g1] [--back 7.15]
// Driver takes its own turns. Repeating it resumes a named build. Individual
// phases: plan, shoot (queue), encode (queue), sound. No retiming or dropped frames.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { parseArgs } from '../lib/args.mjs';
import { openGame, verdict } from '../lib/browser.mjs';
import { turnHolder } from '../lib/queue.mjs';
import { git } from '../lib/view.mjs';
import { command, main, makeSite, named, queued, read, root, save, session } from './site.mjs';
import { captureTurn } from './film-page.mjs';
import { installInsert } from './insert.mjs';

const args = parseArgs(process.argv.slice(2), ['audio','g1']);
const what = args._[0] ?? 'all', name = args.name ?? 'take';
const reuse = args['reuse-mix'];
if (reuse && (reuse === name || args.wav || args.audio)) throw new Error('Choose a separate recorded take as the only audio source.');
const dir = named('film', name), at = (...p) => path.join(dir, ...p);
const index = at('film.json'), readFilm = () => read(index);
const frame = (i) => at('frames', String(i).padStart(6, '0')+'.jpg');
const movie = at(name+'-silent.mp4');
const rate = 60, width = 1920, height = 1080;
function probe(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-count_packets', '-show_streams', '-of', 'json', file], { encoding: 'utf8', windowsHide: true });
  if (r.status) throw new Error(r.stderr);
  return JSON.parse(r.stdout).streams;
}
function checkVideo(file, count) {
  const rows = probe(file), v = rows.find((s) => s.codec_type === 'video');
  if (v?.codec_name !== 'h264' || Number(v.nb_read_packets) !== count || v.avg_frame_rate !== '60/1' || v.width !== width || v.height !== height) throw new Error('Bad video stream '+file);
  return rows;
}
async function plan() {
  const old = fs.existsSync(index) ? readFilm() : null;
  const request = {
    revision: args.main ? main(args.main) : old?.revision ?? main(), name, width, height, rate,
    count: args.seconds ? Math.round(Number(args.seconds)*rate) : old?.count ?? 1200,
    trim: args.from ? Math.round(Number(args.from)*rate) : old?.trim ?? 0,
    seed: Number(args.seed ?? old?.seed ?? 1), quality: args.q ?? old?.quality ?? 'high',
    replay: args.inputs ? fs.readFileSync(args.inputs, 'utf8').trim() : old?.replay ?? null,
  };
  if (args.g1 || old?.insert) {
    const source=(file)=>git(root,['show',request.revision+':'+file]).trim();
    const spec=JSON.parse(source('art/fx/shots.json')).find((shot)=>shot.name==='skimG1');
    if(!spec || spec.space!=='road' || request.seed!==1) throw new Error('G1 requires skimG1 and seed 1');
    const replay=source('src/game/tools/film-g1.txt');
    if(request.replay && request.replay!==replay) throw new Error('G1 requires the inputs on the selected build');
    request.replay=replay;
    const back=args.back ? Math.round(Number(args.back)*rate) : old?.insert?.back ?? 429;
    if(!Number.isInteger(back)||back<=354 || back>465) throw new Error('Use a G1 return cut between 5.90 and 7.75 s');
    request.insert={first:354,back,spec};
  }
  if (!Number.isInteger(request.count) || request.count < 1 || !Number.isInteger(request.trim) || request.trim < 0 || !Number.isInteger(request.seed)) throw new Error('Invalid duration or seed');
  if (old) {
    for (const k of Object.keys(request)) if (JSON.stringify(old[k]) !== JSON.stringify(request[k])) throw new Error('Different '+k+' in this take. Use another --name.');
    console.log('Resuming '+name+' at '+old.done+'/'+old.count+' on '+old.revision.slice(0,8));
    return;
  }
  await makeSite(request.revision);
  fs.mkdirSync(at('frames'), { recursive: true });
  // Pin the audio helpers too. They are outside the build and are never served.
  const files = git(root, ['ls-tree','-r','--name-only',request.revision,'src/audio','art/audio/capture.mjs','art/audio/render.mjs']).trim().split('\n').filter((s) => /\.(ts|mjs)$/.test(s));
  for (const f of files) {
    fs.mkdirSync(path.dirname(at(f)), { recursive: true });
    fs.writeFileSync(at(f), git(root, ['show', request.revision+':'+f]));
  }
  save(index, { ...request, done: 0, soundLog: files.includes('art/audio/capture.mjs'), seams: [], encoded: 0 });
  console.log('Planned '+request.count+' frames of '+request.revision.slice(0,8));
}
async function shoot() {
  const started = Date.now(), film = readFilm();
  if (film.done === film.count) return;
  const build = await makeSite(film.revision);
  let seam;
  const onSave = (n, buf) => {
    if (buf[0] !== 255 || buf[1] !== 216 || buf.at(-1) !== 217) throw new Error('Incomplete JPEG');
    if (n === 'seam.jpg') seam = buf;
    else fs.writeFileSync(at('frames', n), buf);
  };
  const result = await session(build, async ({ browser, url, missing }) => {
    const query = new URLSearchParams({ harness: '', q: film.quality, seed: String(film.seed) });
    const { page, info, problems } = await openGame(browser, url, { width, height, query });
    if (info.software || info.backend !== 'webgpu' || info.quality !== film.quality) throw new Error('Wrong GPU backend or quality');
    await page.evaluate(async (f) => {
      const h = window.__bluehour;
      h.bot(!f.replay);
      h.botSkill(1);
      await h.load({ seed: f.seed, inputs: f.replay ?? undefined });
      h.perf(true);
    }, film);
    if (film.insert) await page.evaluate(installInsert,film.insert);
    const audio = film.soundLog ? await import(pathToFileURL(at('art/audio/capture.mjs')).href) : null;
    if (audio) await audio.arm(page);
    const r = await page.evaluate(captureTurn, { film, budget: 139000-(Date.now()-started), limit: Number(args['turn-frames'] ?? film.count) });
    if (audio && r.done === film.count) {
      const recorded = await audio.save(page, at('take.json'), rate, film.trim);
      if (recorded !== film.count) throw new Error('Audio has '+recorded+' pictures but video has '+film.count);
    }
    const after = await page.evaluate(() => window.__bluehour.info());
    if (missing.length || verdict(after, problems, 'webgpu')) throw new Error('Capture failed '+JSON.stringify(after.faults));
    return r;
  }, { onSave });
  if (film.done) {
    const pixels = (image) => sharp(image).removeAlpha().raw().toBuffer();
    const a = await pixels(frame(film.done-1)), b = await pixels(seam);
    let sum = 0, bad = 0;
    for (let i=0; i<a.length; ++i) { const d = Math.abs(a[i]-b[i]); sum += d; if (d > 16) bad++; }
    const mean = sum/a.length, share = bad/a.length;
    console.log('Replay seam '+film.done+': mean '+mean.toFixed(3)+'/255, '+(100*share).toFixed(3)+'% off by >16');
    if (mean > 1.5 || share > 0.005) throw new Error('Visible replay seam at '+film.done);
    film.seams.push({ at:film.done, mean, share, hash:result.seamHash });
  }
  const { track, events, inputs, done, hash, steps, phase, late } = result;
  fs.writeFileSync(at('inputs.txt'), inputs);
  save(at('track.json'), { columns:['frame','time','metres','speed','altitude','mode','phase','x','y','z','qx','qy','qz','qw','fov','camera'], track, events });
  save(index, { ...film, done, hash, steps, phase, late });
  console.log(done+'/'+film.count+' frames, '+track.at(-1)[2].toFixed(1)+' m, '+phase+', '+late+' late shaders');
}
// Each resumable segment handles at most 600 frames. Concatenation copies encoded
// streams losslessly. All segments use the same BT.601 JPEG -> BT.709 transform.
function encode(timeout=140000) {
  if (!turnHolder()) throw new Error('Encoding requires gpu-turns.');
  const f = readFilm();
  if (f.done !== f.count) throw new Error('Capture unfinished.');
  const start = f.encoded, n = Math.min(f.count-start, 600);
  if (n > 0) {
    const part = 'part-'+start+'.mp4';
    command('ffmpeg', ['-y', '-v', 'error', '-threads', '4', '-framerate', '60', '-start_number', String(start), '-i', at('frames','%06d.jpg'), '-frames:v', String(n),
      '-vf','scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=limited:flags=accurate_rnd+full_chroma_int+lanczos,format=yuv420p',
      '-c:v','libx264','-threads','4','-preset','fast','-crf','15','-profile:v','high','-colorspace','bt709','-color_primaries','bt709','-color_trc','iec61966-2-1','-color_range','tv','-video_track_timescale','60000',at(part)],timeout);
    checkVideo(at(part), n);
    (f.parts ??= []).push(part);
    f.encoded += n;
    save(index, f);
  }
  if (f.encoded === f.count) {
    fs.writeFileSync(at('parts.txt'), f.parts.map((s) => "file '"+s+"'").join('\n')+'\n');
    command('ffmpeg', ['-y','-v','error','-threads','4','-f','concat','-i',at('parts.txt'),'-c','copy','-movflags','+faststart',movie], 12000);
    checkVideo(movie, f.count);
    console.log(movie);
  }
}
function sound(deadline=Date.now()+155000) {
  if (!turnHolder()) throw new Error('Mux requires gpu-turns.');
  const f = readFilm();
  checkVideo(movie, f.count);
  // Compare the actual replay and both event logs before touching the prior mix.
  // A camera adjustment may change the listener, so reuse is always explicit.
  if (reuse) {
    command(process.execPath,[path.join(import.meta.dirname,'compare-takes.mjs'),reuse,name],12000);
    const {a,b,same}=read(at('check','comparison.json'));
    if (!['count','steps','inputs','flight','render','events','audioEvents','triggerTiming'].every(k=>same[k]) ||
        a.first!==b.first || a.back!==b.back) throw new Error('Replay, sound triggers or edit differ. Keep the original film.');
  }
  const mix = reuse ? path.join(named('film',reuse),'mix.wav') : args.wav ? path.resolve(root,args.wav) : at('mix.wav');
  if (!reuse && !args.wav) command(process.execPath, [at('art/audio/render.mjs'), at('take.json'), mix],Math.max(1000,deadline-Date.now()-10000));
  const a = probe(mix)[0];
  if (a.channels !== 2 || Number(a.sample_rate) !== 48000 || Math.abs(Number(a.duration)-f.count/rate) > 1/48000) throw new Error('Expected stereo 48 kHz, exactly 800 samples per frame.');
  const file = at(name+'.mp4');
  command('ffmpeg', ['-y','-v','error','-threads','4','-i',movie,'-i',mix,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','256k','-threads','4','-movflags','+faststart',file],Math.max(1000,deadline-Date.now()));
  if (!checkVideo(file,f.count).some((s) => s.codec_name === 'aac')) throw new Error('Audio mux failed');
  console.log(file);
  // Keep the full 21 s master for the editor and deliver the G1 20 s cut
  // from the same two complete 600-picture parts. Video is copied losslessly.
  if(f.insert && !f.trim && f.count===1260){
    const first=at('parts20.txt'), release=at(name+'-20s.mp4');
    const parts=f.parts.slice(0,2);
    for(const part of parts) checkVideo(at(part),600);
    fs.writeFileSync(first,parts.map((s)=>"file '"+s+"'").join('\n')+'\n');
    command('ffmpeg',['-y','-v','error','-threads','4','-f','concat','-i',first,'-t','20','-i',mix,'-af','afade=t=out:st=19.979:d=0.021',
      '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','256k','-threads','4','-movflags','+faststart',release],
      Math.max(1000,deadline-Date.now()));
    const channels=checkVideo(release,1200);
    if(!channels.some((s)=>s.codec_name==='aac' && s.channels===2 && Math.abs(Number(s.duration)-20)<.001)) throw new Error('Invalid 20 s soundtrack');
    console.log(release);
  }
}
// Use the balance of a ticket for another segment if the previous one fit
// with headroom. The cursor advances after each verified H.264 stream.
const videoDone=()=>readFilm().encoded===readFilm().count && fs.existsSync(movie);
const wantsSound=args.audio || !!args.wav || !!reuse;
const delivered=()=>videoDone() && (!wantsSound || fs.existsSync(at(name+'.mp4')));
async function ticket() {
  const start=Date.now(), stop=start+155000;
  if(readFilm().done<readFilm().count) {
    await shoot();
    if(readFilm().done<readFilm().count || stop-Date.now()<60000) return;
  }
  let last=0;
  while(!videoDone() && stop-Date.now()>Math.max(35000,last*1.5+15000)){
    const t=Date.now();
    encode(stop-t-15000);
    last=Date.now()-t;
  }
  if(videoDone() && wantsSound && stop-Date.now()>30000) sound(stop);
}
if (what === 'ticket') await ticket();
else if (what === 'plan') await plan();
else if (what === 'shoot') await shoot();
else if (what === 'encode') encode();
else if (what === 'sound') sound();
else if (what === 'all') {
  await plan();
  const opt = ['--name', name];
  const turnArgs=[...opt,...(args['turn-frames'] ? ['--turn-frames', args['turn-frames']] : []),
    ...(args.audio ? ['--audio']:[]),...(args.wav ? ['--wav',args.wav] : []),...(reuse ? ['--reuse-mix',reuse] : [])];
  if(delivered() && wantsSound) queued('sound',...turnArgs);
  while(!delivered()) queued('ticket',...turnArgs);
  checkVideo(movie, readFilm().count);
  if(wantsSound) {
    const streams=checkVideo(at(name+'.mp4'),readFilm().count);
    if(!streams.some((s)=>s.codec_name==='aac')) throw new Error('Invalid final mux');
  } else console.log(movie);
} else throw new Error('Use plan, shoot, encode, sound or all.');

