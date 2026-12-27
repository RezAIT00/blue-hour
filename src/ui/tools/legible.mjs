// Can one read every word and hit every button of the screen that is on? Used by look.mjs, needs a page of the game.
// Contrast: the screen once as it is without its letters (their shadow stays), and each line of text against the brightest twentieth of what is behind it.
import sharp from 'sharp';

const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const light = (r, g, b) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Every line of text and every thing to touch: `{ texts: [{ text, size, ratio, need }], things: [{ text, width, height }] }`. */
export async function legible(page) {
  const { texts, things } = await page.evaluate(() => {
    const on = document.querySelector('#ui section.on'), texts = [], things = [];
    if (!on) return { texts, things };
    const seen = (e) => { let o = 1; for (let p = e; p && p.id !== 'ui'; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || s.visibility === 'hidden') return 0; o *= Number(s.opacity); } return o; };
    const colour = (e) => getComputedStyle(e).color.match(/[\d.]+/g).map(Number);
    const walk = document.createTreeWalker(on, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const text = n.textContent.trim(), e = n.parentElement, opacity = text ? seen(e) : 0;
      if (opacity < 0.05) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const [r, g, b, a = 1] = colour(e);
      for (const q of range.getClientRects()) texts.push({ text: text.slice(0, 40), size: parseFloat(getComputedStyle(e).fontSize), rgb: [r, g, b], alpha: a * opacity, box: [q.left, q.top, q.width, q.height] });
    }
    for (const e of on.querySelectorAll('svg.sign')) {
      const q = e.getBoundingClientRect(), [r, g, b, a = 1] = colour(e), opacity = seen(e);
      if (opacity > 0.05) texts.push({ text: e.getAttribute('aria-label'), size: q.height, rgb: [r, g, b], alpha: a * opacity, box: [q.left, q.top, q.width, q.height] });
    }
    for (const e of on.querySelectorAll('button,a,input')) {
      const q = e.getBoundingClientRect();
      if (seen(e) > 0.05 && q.width) things.push({ text: (e.getAttribute('aria-label') ?? e.closest('label')?.textContent ?? e.textContent).trim().slice(0, 40), width: q.width, height: q.height, left: q.left, top: q.top, right: q.right, bottom: q.bottom });
    }
    return { texts, things };
  });
  const bare = await page.addStyleTag({ content: '#ui *{transition:none!important;animation-play-state:paused!important}#ui section *{color:transparent!important}#ui svg path,#ui svg circle{stroke:transparent!important;fill:transparent!important}' });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  await bare.evaluate((e) => e.remove());
  for (const t of texts) {
    const [x, y, w, h] = t.box, x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y)), x1 = Math.min(info.width, Math.ceil(x + w)), y1 = Math.min(info.height, Math.ceil(y + h)), all = [];
    t.cut = x < -0.5 || y < -0.5 || x + w > info.width + 0.5 || y + h > info.height + 0.5;
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
      const o = (j * info.width + i) * 3, r = data[o], g = data[o + 1], b = data[o + 2];
      all.push(ratio(light(...[r, g, b].map((v, k) => v + (t.rgb[k] - v) * t.alpha)), light(r, g, b)));
    }
    all.sort((a, b) => a - b);
    t.ratio = all.length ? all[Math.floor(all.length * 0.05)] : NaN;
  }
  for (const t of things) t.cut = t.left < -0.5 || t.top < -0.5 || t.right > info.width + 0.5 || t.bottom > info.height + 0.5;
  return { texts, things };
}

/** What is not good enough, as lines to print. `smallest`: the least size of a letter at this window. */
export function complaints(name, { texts, things }, smallest = 16) {
  const out = [];
  for (const t of texts) {
    if (t.size < smallest - 0.01) out.push(`${name}: "${t.text}" is ${t.size.toFixed(1)} px`);
    if (!(t.ratio >= 4.5)) out.push(`${name}: "${t.text}" ${t.ratio.toFixed(1)} to 1`);
    if (t.cut) out.push(`${name}: "${t.text}" runs out of the window`);
  }
  for (const t of things) {
    if (t.height < 43.99) out.push(`${name}: "${t.text}" is ${t.height.toFixed(0)} px high to touch`);
    if (t.cut) out.push(`${name}: button "${t.text}" runs out of the window`);
  }
  // Two buttons may not lie on one another.
  for (let i = 0; i < things.length; i++) for (let j = i + 1; j < things.length; j++) {
    const a = things[i], b = things[j], w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > 1 && h > 1) out.push(`${name}: "${a.text}" and "${b.text}" lie on one another, ${w.toFixed(0)} x ${h.toFixed(0)} px`);
  }
  return out;
}
