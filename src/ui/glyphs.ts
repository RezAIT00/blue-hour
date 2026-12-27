/**
 * Numerals and the name of the game, drawn by us with one pen, the way a house painter does numbers on a door: one width of stroke, flat ends. Owner: O5.
 * No font file is needed and none is used. Every glyph is 14 high; `w` is how far the next one stands away, without the gap.
 */
export interface Glyph { readonly w: number; readonly d: string }
const SIX = 'M7.3 1.5C6.5.55 5.5 0 4.4 0 1.7 0 0 2.9 0 7.8v2C0 12.4 1.7 14 4 14s4-1.7 4-4.2-1.6-4.1-3.9-4.1C1.9 5.7.3 7.2 0 9.3';
export const GLYPHS: Readonly<Record<string, Glyph>> = {
  0: { w: 8, d: 'M4 0C6.6 0 8 1.8 8 4.4v5.2C8 12.2 6.6 14 4 14S0 12.2 0 9.6V4.4C0 1.8 1.4 0 4 0Z' },
  1: { w: 4.6, d: 'M.2 2.9 4 0V14' },
  2: { w: 8, d: 'M.2 4C.2 1.6 1.8 0 4.1 0S8 1.5 8 3.8C8 6.6 5.4 8.3.3 14H8.2' },
  3: { w: 7.8, d: 'M.5 0H7.4L3.5 5.6C6.2 5.5 7.9 7.2 7.9 9.7S6.3 14 3.8 14C2 14 .6 13.1 0 11.5' },
  4: { w: 8.4, d: 'M5 0 0 10H8.6M6.4 6.4V14' },
  5: { w: 7.9, d: 'M7.4 0H1.4L.7 6.5C1.5 5.8 2.6 5.4 3.8 5.4 6.3 5.4 8 7.1 8 9.6S6.2 14 3.8 14C2 14 .6 13.1 0 11.6' },
  6: { w: 8, d: SIX },
  7: { w: 7.6, d: 'M0 0H7.8L3 14' },
  8: { w: 8, d: 'M4 6.6C1.9 6.6.6 5.3.6 3.4S1.9 0 4 0 7.4 1.5 7.4 3.4 6.1 6.6 4 6.6ZM4 6.6C1.6 6.6 0 8.1 0 10.3S1.6 14 4 14 8 12.5 8 10.3 6.4 6.6 4 6.6Z' },
  9: { w: 8, d: 'M.7 12.5C1.5 13.45 2.5 14 3.6 14 6.3 14 8 11.1 8 6.2v-2C8 1.6 6.3 0 4 0S0 1.7 0 4.2 1.6 8.3 3.9 8.3C6.1 8.3 7.7 6.8 8 4.7' },
  B: { w: 8.2, d: 'M4 6.6C6.3 6.6 7.6 5.3 7.6 3.3S6.3 0 4 0H0V14H4.3C6.9 14 8.4 12.5 8.4 10.3S6.9 6.6 4.3 6.6H0' },
  L: { w: 6.8, d: 'M0 0V14H7' },
  U: { w: 8.4, d: 'M0 0V9.7C0 12.4 1.6 14 4.2 14S8.4 12.4 8.4 9.7V0' },
  E: { w: 7, d: 'M7 0H0V14H7.2M0 6.6H6' },
  H: { w: 8.6, d: 'M0 0V14M8.6 0V14M0 6.6H8.6' },
  O: { w: 9, d: 'M4.5 0C7.4 0 9 2 9 4.7v4.6C9 12 7.4 14 4.5 14S0 12 0 9.3V4.7C0 2 1.6 0 4.5 0Z' },
  R: { w: 8.2, d: 'M0 14V0H4.2C6.7 0 8.1 1.5 8.1 3.8S6.7 7.6 4.2 7.6H0M4.6 7.6 8.5 14' },
  ' ': { w: 5.4, d: '' },
  ',': { w: 0.6, d: '' }, // thousands stand a little apart, without a mark
};
const GAP = 3.1;

/** Where each sign of a text goes: for the pen, and for a test. */
export function set(text: string): { width: number; signs: ReadonlyArray<{ x: number; d: string }> } {
  const signs: Array<{ x: number; d: string }> = [];
  let x = 0;
  for (const c of text) {
    const g = GLYPHS[c];
    if (!g) throw new Error(`no glyph for "${c}"`);
    if (g.d) signs.push({ x, d: g.d });
    x += g.w + GAP;
  }
  return { width: Math.max(0, x - GAP), signs };
}
export const grouped = (n: number): string => String(Math.max(0, Math.floor(n))).replace(/\B(?=(\d{3})+$)/g, ',');

const NS = 'http://www.w3.org/2000/svg';
/** A line of our signs. `show` touches only what has changed. */
export class Sign {
  readonly el = document.createElementNS(NS, 'svg');
  private readonly marks: SVGPathElement[] = [];
  private now = '';
  /** `stroke`: width of the pen, the height of a sign is 14. */
  constructor(className: string, private readonly stroke = 1.5) {
    this.el.setAttribute('class', `sign ${className}`);
    this.el.setAttribute('stroke-width', String(stroke));
    this.el.setAttribute('role', 'img');
  }
  show(text: string, label = text): void {
    if (text === this.now) return;
    this.now = text;
    const { width, signs } = set(text), { marks, stroke } = this, edge = stroke / 2 + 0.1;
    for (let i = 0; i < Math.max(signs.length, marks.length); i++) {
      const s = signs[i];
      let m = marks[i];
      if (!m) this.el.append((m = marks[i] = document.createElementNS(NS, 'path')));
      m.style.display = s ? '' : 'none';
      if (!s) continue;
      if (m.getAttribute('d') !== s.d) m.setAttribute('d', s.d);
      m.setAttribute('transform', `translate(${s.x.toFixed(1)} 0)`);
    }
    this.el.setAttribute('viewBox', `${-edge} ${-edge} ${(width + 2 * edge).toFixed(1)} ${14 + 2 * edge}`);
    this.el.style.aspectRatio = `${(width + 2 * edge).toFixed(1)} / ${14 + 2 * edge}`;
    this.el.setAttribute('aria-label', label);
  }
}
