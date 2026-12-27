// Inspect an actual G1 pass. No pinning or fake water. Every camera
// replays O5's seed and inputs, including the actual thrust and gimbals.
// $Q node art/fx/skim.mjs reel --views game,skimG1,wake --film
// $Q node art/fx/skim.mjs pulse --pulse --from 0.60 --to 2.1 --views game --film --scale 1 --size 1920x1080 --keep 6
// $Q node art/fx/skim.mjs night --seed 4 --rain 1 --night 1 --views game --from 88.4 --to 89.1 --film
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import sharp from 'sharp';
import { launch, openGame, serve, verdict, write } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
import { turnHolder } from '../../tools/lib/queue.mjs';
import { parseArgs, list } from '../../tools/lib/args.mjs';
if (!turnHolder()) throw Error('Use gpu-turns');
sharp.concurrency(1);
const args = parseArgs(process.argv.slice(2), ['film', 'lean', 'pulse']);
const root = process.cwd(), out = path.resolve(root, 'out/S4', args._[0] ?? 'look');
const [width, height] = (args.size ?? '1280x720').split('x').map(Number);
const seed = Number(args.seed ?? 1);
const inputFile = args.seed || args.pulse ? null : 'src/game/tools/film-g1.txt';
const inputs = args.pulse ? '96:,120:B,120:' : inputFile ? fs.readFileSync(inputFile, 'utf8').trim() : undefined;
const forced = {};
if (args.rain !== undefined) forced.rain = Number(args.rain);
if (args.night !== undefined) forced.night = Number(args.night);
const selected = JSON.parse(fs.readFileSync('art/fx/shots.json','utf8'));
const fps = 60, dt = args.film ? (Number(args.scale ?? 0.25) / fps) : 1 / fps;
const from = Number(args.from ?? 6.1), to = Number(args.to ?? 7.9);
const quality = args.q ?? 'high', backend = args.backend ?? 'webgpu';
const cols = 4, total = Math.round((to - from) / dt) + 1;
if (args.main || args.base) process.env.BLUEHOUR_MAIN=args.main??args.base;
const view = await openView(root, args.main ? undefined : args.as ?? 'S4', 'shoot');
fs.mkdirSync(out, { recursive: true });
// Encode as frames arrive. For a long film retain the full metadata
// while saving disk only for sheet frames and every --keep Nth still.
const keep = Math.max(1, Math.trunc(Number(args.keep ?? 1)));
const every = Math.max(1, Math.ceil(total / 20));
let encoder, closed, previous;
const changes = {}, tiles = new Map();
const { server, url } = await serve(root, view.dir, { async onSave(name, bytes) {
  if (!/^[\w-]+-\d{4}\.jpg$/.test(name)) throw Error('Unexpected frame name');
  const index = Number(name.slice(-8,-4));
  const edge = args.pulse && (Math.abs(from+index*dt-0.8)<0.06 || Math.abs(from+index*dt-1.8)<0.125);
  if (edge || !encoder || index % keep === 0 || index === total - 1 || (args.lean && index === 21)) {
    write(path.join(out, name), bytes);
  } else if (index % every === 0) {
    if (args.lean) tiles.set(name, await sharp(bytes).resize(416,234).jpeg({quality:94}).toBuffer());
    else write(path.join(out, name), bytes);
  }
  // Compare every image as it passes the encoder, even when the JPEG
  // itself is not retained. Reset at the start of the other lens.
  if (encoder) {
    const sample = await sharp(bytes).resize(320,180).greyscale().raw().toBuffer();
    if (index) {
      let sum = 0, jumped = 0;
      for (let j = 0; j < sample.length; j++) {
        const diff = Math.abs(sample[j] - previous[j]);
        sum += diff;
        if (diff > 48) jumped++;
      }
      changes[name] = { mean: +(sum / sample.length).toFixed(4), jumped };
    }
    previous = sample;
  }
  if (encoder && !encoder.stdin.write(bytes)) {
    if (encoder.stdin.destroyed) throw Error('Encoder has closed');
    await once(encoder.stdin, 'drain');
  }
} });
const browser = await launch(), deadline = setTimeout(() => void browser.close(), Math.max(1,Math.min(143000,Number(process.env.S4_STOP??Infinity)-Date.now())));
const records = {};
try {
  const { page, problems } = await openGame(browser, url, {
    width, height, query: new URLSearchParams({ harness: '', seed: '1', q: quality, backend }),
  });
  for (const name of list(args.views ?? 'game,skimG1,wake')) {
    const spec = selected.find(s => s.name === (name === 'stop' ? 'skimG1' : name));
    if (name !== 'game' && !spec) throw Error('Unknown shot ' + name);
    const stride = args.film ? 1 : Number(args.every ?? 6);
    if (args.film) {
      if (fs.existsSync(path.join(out,name+'.mp4'))) throw Error('Please give this film a new directory');
      encoder = spawn('ffmpeg', ['-v','error','-n','-threads','1','-filter_threads','1',
        '-f','mjpeg','-framerate',String(fps),'-i','pipe:0','-threads','2','-c:v','libx264','-preset','veryfast',
        '-crf','14','-pix_fmt','yuv420p','-movflags','+faststart',name+'.mp4'],
        {cwd:out,windowsHide:true,stdio:['pipe','inherit','inherit']});
      closed = once(encoder, 'close');
      encoder.stdin.on('error', error => console.error(error.message));
    }
    const frames = await page.evaluate(async ({ spec, name, from, dt, inputs, total, stride, seed, forced }) => {
      const h = window.__bluehour, e = h.engine;
      h.bot(!inputs);
      if (!inputs) h.botSkill(1);
      await h.load({ seed, inputs, forced });
      await h.skip(from - 0.5 + 1 / 120);
      e.shot = spec ?? null;
      await h.step(30);
      const track = [], c = e.ctx.courier, air = e.ctx.air;
      const round = value => Math.round(value * 10000) / 10000;
      for (let i = 0; i < total; i++) {
        // The shot starts tracking. Bring the lens to rest above the
        // puddle so that the collapse and the last rings stay in view.
        if (name === 'stop' && from + dt * i >= 6.32) {
          const t = Math.min(1, (from + dt * i - 6.32) / 0.22);
          // The rendered eye follows the interpolated courier, 1/120 s
          // behind the last simulation sample. Match it at the cut.
          const at = 98.6781 + 9.32 * .22 * (t - t ** 3 + 0.5 * t ** 4);
          e.shot = { ...spec, space: 'block', block: 'canalGrand', at };
        }
        if (i % stride !== 0) { await h.step(1); continue; }
        const blob = await h.capture('image/jpeg', 0.981, i === 0 ? 0 : dt);
        const file = name + '-' + String(i).padStart(4,'0') + '.jpg';
        const result = await fetch('/__save/' + file, { method: 'POST', body: blob });
        if (!result.ok) throw Error('saving ' + file + ': ' + result.status);
        const sole = e.ctx.courierVisual.body.filter(b => b.part.startsWith('foot'))
          .map(b => round(Math.min(b.a.y, b.b.y) - b.radius - air.downwash.centre.y));
        const lens = e.camera;
        const legs = Object.fromEntries(['pelvis','kneeLeft','kneeRight','footLeft','footRight'].map(name => {
          const joint = e.ctx.courierVisual.joint(name, lens.position.clone());
          const ndc = joint.project(lens);
          return [name, [round((1+ndc.x)*.5),round((1-ndc.y)*.5)]];
        }));
        track.push({ file, legs, time: round(e.renderInfo.time), run: round(c.distance), altitude: round(c.altitude), sole,
          waterTime: round(air.water.value.x), wallEnd: round(air.trail.crownUntil),
          rain:round(e.ctx.light.rain), runoff:round(air.drains?.left ?? 0),
          returnWave: air.trail.ring.value.toArray().map(round),
          thrust: round(c.thrust), button:c.burning, heat:round(air.nozzleHeat ?? 0), puff:round(air.pulse?.puff ?? 0),
          lit:e.slots.find(s=>s.key==='fx').ctx.world.children.find(m=>m.name==='fx.exhaust')?.visible,
          pressure: round(air.downwash.strength), depth: round(air.ground.waterDepth),
          strike: air.downwash.centre.toArray().map(round), eye: e.camera.position.toArray().map(round),
          power: round(air.available), open: round(air.cavity.value.w), state: h.stateHash() });
      }
      return track;
    }, { spec, name, from, dt, inputs, total, stride, seed, forced });
    if (encoder) {
      encoder.stdin.end();
      const [code] = await closed;
      encoder = undefined;
      if (code) throw Error('ffmpeg exit ' + code);
    }
    for (const frame of frames) frame.change = changes[frame.file];
    records[name] = frames;
    const take = Math.max(1, Math.ceil(frames.length / 20));
    // Even sampling misses the very first picture of a press. For
    // the one-second ignition strip keep consecutive edge frames.
    const button = args.pulse && args.film && !args.lean && dt===1/60;
    const stills = frames.filter(({time}, i) => i % take === 0 ||
      (button && (Math.abs(time-0.8) < 0.04 || (time >= 1.78 && time <= 1.92))));
    const w = button ? 320 : 416, h = button ? 180 : 234, rows = Math.ceil(stills.length / cols), items = [];
    for (let i = 0; i < stills.length; i++) {
      const frame = stills[i], left = i % cols * w, top = Math.floor(i / cols) * (h + 18);
      const tile = tiles.get(frame.file) ?? await sharp(path.join(out, frame.file)).resize(w,h).jpeg({quality:94}).toBuffer();
      const state = frame.button ? 'pressed' : frame.lit ? 'closing' : frame.puff ? 'puff' : 'off';
      const title = Buffer.from('<svg width="'+w+'" height="18"><text x="5" y="13" fill="#eeeeee" font-size="12" font-family="Arial">' +
        frame.time + ' s   /   ' + (button ? state : frame.run + ' m') + '   /   ' + frame.altitude + ' m high   /   ' + Math.round(frame.thrust*100) + '%</text></svg>');
      items.push({input:tile,left,top:top+18}, {input:title,left,top});
    }
    await sharp({create:{width:w*cols,height:(h+18)*rows,channels:3,background:'#151515'}}).composite(items)
      .jpeg({quality:96}).toFile(path.join(out,name+'-sheet.jpg'));
    const closest = frames.reduce((a,b) => Math.abs(a.run - 55) < Math.abs(b.run - 55) ? a : b);
    console.log(name, frames.length, 'frames,', JSON.stringify(closest));
  }
  const info = await page.evaluate(() => window.__bluehour.info());
  const status = verdict(info, problems, backend);
  if(args.pulse && dt===1/60 && args.film){
    for(const [camera,frames] of Object.entries(records)) {
      const on=frames.filter(f=>f.button),first=on[0],last=on.at(-1);
      const off=frames.filter(f=>f.time>last?.time);
      if(on.length!==60||!first?.lit||!last?.lit||!off.some(f=>!f.lit&&f.puff>0)||off.at(-1)?.puff!==0)
        problems.push('Check ignition '+camera);
      console.log(camera,{first:first?.time,on:on.length,lit:off.filter(f=>f.lit).length,puff:off.filter(f=>f.puff>0).length,last:off.at(-1)?.time});
    }
    if(problems.length){console.log(problems);process.exitCode=1;}
  }
  const file = { main: view.head, overlay: args.main ? null : args.as ?? 'S4', seed, forced, inputFile, inputs, quality, backend, width, height, from, to, dt, keep, problems, faults: info.faults, records };
  write(path.join(out,'track.json'), JSON.stringify(file,null,2));
  if (status) process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  encoder?.stdin.end();
  await browser.close();
  await server.close();
}
