// The numbers of the lamps that move and of the contact shadows, in one small picture that every shader reads. As arrays of uniforms each shader kept a
// copy of its own, and all of them were written again in every picture: 200 to 400 KB. This is 6 KB, once.
import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import { type N, t } from '../materials/tsl';
import { fetch } from './gpu';

const WIDE = 24;
/** Rows: lamps place, light and way, contacts place and turn, how many there are of both, ten for what burns where at first light, and the street lamps near us. */
export const ROW = { lampAt: 0, lampLight: 1, lampWay: 2, contactAt: 3, contactTurn: 4, count: 5, burns: 6, posts: 16 } as const;
const ROWS = 17;

export class Table {
  private readonly data = new Float32Array(WIDE * ROWS * 4);
  private readonly picture = new DataTexture(this.data, WIDE, ROWS, RGBAFormat, FloatType);
  private changed = true;
  constructor() {
    this.picture.name = 'lamps and contacts';
    this.picture.minFilter = this.picture.magFilter = NearestFilter;
    this.picture.generateMipmaps = false;
    this.picture.needsUpdate = true;
  }
  set(row: number, i: number, x: number, y: number, z: number, w: number): void {
    const { data } = this, at = (row * WIDE + i) * 4;
    if (data[at] === Math.fround(x) && data[at + 1] === Math.fround(y) && data[at + 2] === Math.fround(z) && data[at + 3] === Math.fround(w)) return;
    data[at] = x; data[at + 1] = y; data[at + 2] = z; data[at + 3] = w;
    this.changed = true;
  }
  /** After all of a picture's numbers are in. */
  send(): void { if (this.changed) { this.picture.needsUpdate = true; this.changed = false; } }
  get(row: number, i: N): N { return fetch(this.picture, t.ivec2(i, row)); }
  at(i: N, row: N): N { return fetch(this.picture, t.ivec2(i, row)); }
}
