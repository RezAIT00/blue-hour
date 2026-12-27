// Puts pictures of the same height beside each other to compare them. node art/light/beside.mjs <out.png> <left> <right> [...]
import sharp from 'sharp';
const [to, ...from] = process.argv.slice(2), H = 1080, GAP = 12;
const parts = await Promise.all(from.map(async (f) => { const { data, info } = await sharp(f).resize({ height: H }).png().toBuffer({ resolveWithObject: true }); return { data, width: info.width }; }));
const width = parts.reduce((a, p) => a + p.width, 0) + GAP * (parts.length - 1);
let left = 0;
await sharp({ create: { width, height: H, channels: 3, background: '#808080' } }).composite(parts.map((p) => { const c = { input: p.data, left, top: 0 }; left += p.width + GAP; return c; })).png().toFile(to);
console.log(to, width, H);
