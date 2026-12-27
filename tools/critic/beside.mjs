// node tools/critic/beside.mjs [--in out/critic/match] [--out out/critic/g0]
// Recompose only. Unmodified 1920-wide references stay in ignored out/critic/ref.
// Comparing images never moves a pixel to hide a registration error.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parseArgs } from '../lib/args.mjs';
import { findRoot } from '../lib/view.mjs';

const args = parseArgs(process.argv.slice(2), ['compact']), root = findRoot(import.meta.dirname);
const base = path.join(root, 'out/critic');
const input = path.resolve(root, args.in ?? 'out/critic/match');
const out = path.resolve(root, args.out ?? path.join(input, 'beside'));
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const specs = read(path.join(import.meta.dirname, 'controls.json'));
const shots = read(path.join(import.meta.dirname, 'match.json'));
const fit = read(path.join(base, 'fit.json'));
const summary = read(path.join(input, 'summary.json'));
const tall = args.portraits && path.resolve(root,args.portraits);
const portraitInfo = tall && read(path.join(tall,'summary.json'));
if (tall && (portraitInfo.main !== summary.main || portraitInfo.backend !== summary.backend ||
  portraitInfo.quality !== summary.quality || portraitInfo.faults?.length || portraitInfo.problems.length ||
  portraitInfo.size[0] !== 1920 || portraitInfo.size[1] !== 2880)) throw new Error('Portraits must match this build, backend and quality.');
const hash = summary.main.slice(0, 8);
const w = 1920, h = 1080, gap = 8, bar = 54, bg = '#101316';
if (summary.size[0] !== w || summary.size[1] !== h) throw new Error('Capture 1920x1080. A different aspect ratio changes the lens shift.');
if (summary.faults?.length || summary.problems.length) throw new Error('There were capture errors. See summary.json.');
fs.mkdirSync(out, { recursive: true });
sharp.concurrency(2);
const xml = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
function label(title, meta) {
  return Buffer.from('<svg width="1920" height="54"><rect width="100%" height="100%" fill="'+bg+'"/>'+
    '<g font-family="Arial" font-size="25" fill="#f9fafb"><text x="14" y="36" font-weight="600">'+xml(title)+'</text>'+
    '<text x="1904" y="36" fill="#b2c0c7" text-anchor="end" font-size="22">'+xml(meta)+'</text></g></svg>');
}
const rgb = { width: w, height: h, channels: 3 };
const render = (buf) => sharp(buf, { raw: rgb });
const png = (pipe) => pipe.png({ compressionLevel: 3 });
async function save(buf, name) {
  if (args.compact) return png(render(buf)).toBuffer();
  const file = path.join(out, name + '.png');
  await png(render(buf)).toFile(file);
  return file;
}
// Sobel magnitude on a lightly blurred luma plane. The two sources are independent.
// Red is the photograph, cyan the renderer, white when they agree.
async function edges(buf) {
  const l = await render(buf).greyscale().blur(1.35).raw().toBuffer();
  const r = Buffer.alloc(w*h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = w*y+x, a = p-w, b = p+w;
    const gx = l[a+1]+2*l[p+1]+l[b+1]-l[a-1]-2*l[p-1]-l[b-1];
    const gy = l[b+1]+2*l[b]+l[b-1]-l[a+1]-2*l[a]-l[a-1];
    r[p] = Math.min(255, Math.max(0, Math.round(2.6*(Math.sqrt(gx*gx+gy*gy)-12))));
  }
  return r;
}
const rows = [];
for (const [i, shot] of shots.entries()) {
  const { name } = shot, spec = specs[name], e = fit.find((r) => r.name === name);
  const portrait = tall && spec.height > h;
  const src = path.join(base, 'ref', spec.source), art = path.join(portrait ? tall : input, name+'.png');
  const [s, g] = await Promise.all([sharp(src).metadata(), sharp(art).metadata()]);
  if (s.width !== w || s.height !== spec.height || g.width !== w || g.height !== (portrait ? spec.height : h) || !(portrait ? portraitInfo : summary).shots[name]) throw new Error('Wrong image or size for '+name);
  const pixels = (img) => img.removeAlpha().toColourspace('srgb').raw().toBuffer();
  const a = await pixels(sharp(src).extract({ left: 0, top: spec.top, width: w, height: h }));
  const b = await pixels(portrait ? sharp(art).extract({ left:0, top:spec.top, width:w, height:h }) : sharp(art));
  if (portrait) {
    const full = { width:w*2, height:spec.height+bar, channels:3, background:bg };
    await png(sharp({ create:full }).composite([
      { input:label(spec.title,spec.credit),left:0,top:0 },
      { input:label('BLUE HOUR   /   '+hash, 'Full sensor   /   zero shift'),left:w,top:0 },
      { input:src, left:0, top:bar }, { input:art,left:w,top:bar },
    ])).toFile(path.join(out,name+'-full.png'));
  }
  const blend = Buffer.alloc(a.length), lines = Buffer.alloc(a.length);
  const ref = await edges(a), game = await edges(b);
  for (let k = 0; k < a.length; ++k) blend[k] = (a[k]+b[k]+1)>>1;
  for (let p = 0; p < w*h; ++p) {
    lines[3*p] = ref[p];
    lines[3*p+1] = lines[3*p+2] = game[p];
  }
  const number = '0'+(i+1);
  rows.push([
    [await save(a, name+'-reference'), number+'   '+spec.title, spec.credit+'   /   crop'],
    [portrait ? await save(b,name+'-game') : art, 'BLUE HOUR   /   '+hash+(portrait ? '   /   full sensor crop' : ''), summary.backend+'   /   '+summary.quality+'   /   '+shot.focalLengthMm.toFixed(1)+' mm across 36 mm   /   '+shot.position[1].toFixed(2)+' m above road'],
    [await save(blend, name+'-half'), number+'   50% blend', e.controls+' survey samples   /   fit RMS '+e.rmsPx+' px   /   max '+e.maxPx+' px'],
    [await save(lines, name+'-edges'), 'Edge comparison', 'RED   photo       CYAN   game       WHITE   both'],
  ]);
}
async function sheet(file, cols, scale) {
  const cw = Math.round(w*scale), ch = Math.round(h*scale), cap = Math.round(bar*scale);
  const layers = [];
  for (const [j, row] of rows.entries()) for (const [i, col] of cols.entries()) {
    const [image, title, meta] = row[col], left = i*(cw+gap), top = j*(ch+cap+gap);
    const cell = async (source, height) => scale === 1 ? source : png(sharp(source).resize(cw, height)).toBuffer();
    layers.push({ input: await cell(label(title, meta), cap), left, top }, { input: await cell(image, ch), left, top: top+cap });
  }
  const create = { width: cols.length*(cw+gap)-gap, height: rows.length*(ch+cap+gap)-gap, channels: 3, background: bg };
  await png(sharp({ create }).composite(layers)).toFile(path.join(out, file));
  console.log(path.join(out, file));
}
// For repeated reviews keep exactly one native copy of each cell.
if (args.compact) await sheet('sheet.png', [0,1,2,3], 1);
else {
  await sheet('pairs.png', [0,1], 1);
  await sheet('overlays.png', [2,3], 1);
  await sheet('sheet.png', [0,1,2,3], 0.5);
}
fs.writeFileSync(path.join(out, 'registration.json'), JSON.stringify({ main: summary.main, portraitCrops: !!tall, shots, specs, fit }, null, 2));

