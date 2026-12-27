import sharp from 'sharp';

const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** Pictures side by side with a label above each. */
export async function sheet(items, file, { columns = 4, cell = 640, ratio = 9 / 16 } = {}) {
  const w = cell, h = Math.round(w * ratio), pad = 6, bar = 24;
  const cells = await Promise.all(items.map(async ({ file: f, label }, i) => {
    const text = Buffer.from(`<svg width="${w}" height="${bar}"><rect width="100%" height="100%" fill="#111"/><text x="6" y="17" font-family="Arial" font-size="15" fill="#fff">${escape(label)}</text></svg>`);
    const left = pad + (i % columns) * (w + pad), top = pad + Math.floor(i / columns) * (h + bar + pad);
    return [{ input: text, left, top }, { input: await sharp(f).resize(w, h, { fit: 'contain', background: '#111' }).toBuffer(), left, top: top + bar }];
  }));
  const rows = Math.ceil(items.length / columns);
  const image = sharp({ create: { width: pad + columns * (w + pad), height: pad + rows * (h + bar + pad), channels: 3, background: '#111' } }).composite(cells.flat());
  await (file.endsWith('.jpg') ? image.jpeg({ quality: 88 }) : image.png()).toFile(file);
}
/** A picture with boxes and rings drawn on it. */
export async function mark(file, out, width, height, shapes) {
  const body = shapes.map((s) => (s.box
    ? `<rect x="${s.box[0]}" y="${s.box[1]}" width="${s.box[2] - s.box[0]}" height="${s.box[3] - s.box[1]}" fill="none" stroke="#f0f" stroke-width="3"/>`
    : `<circle cx="${s.at[0]}" cy="${s.at[1]}" r="${s.r ?? 12}" fill="none" stroke="#f0f" stroke-width="2"/>`)
    + (s.text ? `<text x="${s.box ? s.box[0] : s.at[0] + 16}" y="${(s.box ? s.box[1] : s.at[1]) - 6}" font-family="Arial" font-size="20" fill="#f0f" stroke="#000" stroke-width="0.5">${escape(s.text)}</text>` : '')).join('');
  await sharp(file).composite([{ input: Buffer.from(`<svg width="${width}" height="${height}">${body}</svg>`), left: 0, top: 0 }]).png().toFile(out);
}
