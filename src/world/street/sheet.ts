/** Collects flat faces into one mesh. A frame says how a front stands in the street, so the same front can be drawn on either side and round a corner. Owner: O3. */
import { BufferAttribute, BufferGeometry, Color } from 'three';

/** `u` runs along the front, `y` up, `o` out of the wall towards the street. */
export interface Frame { readonly x: number; readonly z: number; readonly ux: number; readonly uz: number; readonly ox: number; readonly oz: number }
type P = readonly [number, number, number];
const tint = new Color(), RIGHT: ReadonlyArray<P> = [[1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0]], LEFT: ReadonlyArray<P> = [[-1, 0, 0], [-1, 0, 0], [-1, 0, 0], [-1, 0, 0]];
export class Sheet {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly colour: number[] = [];
  private readonly uv: number[] = [];
  private readonly index: number[] = [];
  private f: Frame = { x: 0, z: 0, ux: 0, uz: -1, ox: -1, oz: 0 };
  private turned = false;
  private c: P = [1, 1, 1];
  /** What rain, wheels and soot have done to the paint: 1 as painted. Asked for every corner: along the front, up, out. */
  grime: ((u: number, y: number, o: number) => number) | null = null;
  /** Far away houses lie closer together in colour than from close by: so much of every paint goes over to one calm grey (0 none .. 1 all). */
  calm = 0;

  frame(f: Frame): this {
    this.f = f;
    // (u x y) . o: below zero means that the frame is a mirror image and faces have to run the other way round.
    this.turned = -f.uz * f.ox + f.ux * f.oz < 0;
    return this;
  }
  paint(color: number, light = 1): this {
    tint.setHex(color);
    const k = this.calm;
    this.c = [(tint.r + (0.225 - tint.r) * k) * light, (tint.g + (0.205 - tint.g) * k) * light, (tint.b + (0.19 - tint.b) * k) * light];
    return this;
  }
  /** Four corners, seen from outside against the clock, in the frame: [u, y, o]. */
  quad(a: P, b: P, c: P, d: P, round?: ReadonlyArray<P>, paints?: ReadonlyArray<P>): void {
    const { f, position, normal, colour, uv, index, turned } = this, first = position.length / 3;
    // A triangle whose last corner is its first has no direction by that corner, and stood black in the gables: then the third one counts.
    const e = d[0] === a[0] && d[1] === a[1] && d[2] === a[2] ? c : d;
    const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], bx = e[0] - a[0], by = e[1] - a[1], bz = e[2] - a[2];
    let nu = ay * bz - az * by, ny = az * bx - ax * bz, no = ax * by - ay * bx;
    const l = Math.hypot(nu, ny, no) || 1;
    nu /= l; ny /= l; no /= l;
    let corner = 0, k = 0;
    for (const p of [a, b, c, d]) {
      // Round things bring the direction of each corner with them.
      if (round) [nu, ny, no] = round[corner++]!;
      position.push(f.x + p[0] * f.ux + p[2] * f.ox, p[1], f.z + p[0] * f.uz + p[2] * f.oz);
      normal.push(nu * f.ux + no * f.ox, ny, nu * f.uz + no * f.oz);
      const q = paints ? paints[k++]! : this.c, g = this.grime ? this.grime(p[0], p[1], p[2]) : 1;
      colour.push(q[0] * g, q[1] * g, q[2] * g);
      uv.push(Math.abs(nu) > 0.7 ? p[2] : p[0], Math.abs(ny) > 0.7 ? p[2] : p[1]);
    }
    if (turned) index.push(first, first + 2, first + 1, first, first + 3, first + 2);
    else index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  /** A face that shows a piece of a picture: the place of each corner in it. */
  picture(a: P, b: P, c: P, d: P, at: ReadonlyArray<readonly [number, number]>): void {
    this.quad(a, b, c, d);
    this.uv.splice(-8, 8, ...at.flat());
  }
  /** A face whose corners keep so much of the paint each: where two walls meet it is darker, which the coarse light of the street does not know. */
  shaded(a: P, b: P, c: P, d: P, by: readonly [number, number, number, number]): void {
    const q = this.c;
    this.quad(a, b, c, d, undefined, by.map((k): P => [q[0] * k, q[1] * k, q[2] * k]));
  }
  /** A run of rust or soot below `y`, `long` metres down: strongest above and in its middle, it fades into the paint. `by` is what is left of the paint. */
  stain(u: number, y: number, wide: number, long: number, o: number, by: P): void {
    const { c } = this, part = (k: number): P => [c[0] * (1 - k + k * by[0]), c[1] * (1 - k + k * by[1]), c[2] * (1 - k + k * by[2])], h = wide / 2, m = y - long * 0.35, e = y - long, top = part(1), mid = part(0.62), side = part(0.25);
    this.quad([u - h, m, o], [u, m, o], [u, y, o], [u - h, y, o], undefined, [c, mid, top, side]);
    this.quad([u, m, o], [u + h, m, o], [u + h, y, o], [u, y, o], undefined, [mid, c, side, top]);
    this.quad([u - h * 0.7, e, o], [u, e, o], [u, m, o], [u - h, m, o], undefined, [c, c, mid, c]);
    this.quad([u, e, o], [u + h * 0.7, e, o], [u + h, m, o], [u, m, o], undefined, [c, c, c, mid]);
  }
  /** A broken stripe of dirt below `y` from `u0` to `u1`: how strong it is and how far down it reaches changes every hand's breadth or two. */
  grimy(u0: number, u1: number, y: number, long: number, o: number, by: P, roll: (i: number) => number): void {
    if (u1 - u0 < 0.06) return;
    const { c } = this, n = Math.max(1, Math.round((u1 - u0) / 0.27)), part = (k: number): P => [c[0] * (1 - k + k * by[0]), c[1] * (1 - k + k * by[1]), c[2] * (1 - k + k * by[2])];
    const at = Array.from({ length: n + 1 }, (_, i) => { const q = roll(2 * i); return { u: u0 + ((u1 - u0) * i) / n, k: 0.18 + 0.82 * q * q, e: y - long * (0.35 + 0.65 * roll(2 * i + 1)) }; });
    for (let i = 0; i < n; i++) {
      const p = at[i]!, q = at[i + 1]!, m = (z: { e: number }): number => y + (z.e - y) * 0.4;
      this.quad([p.u, m(p), o], [q.u, m(q), o], [q.u, y, o], [p.u, y, o], undefined, [part(p.k * 0.82), part(q.k * 0.82), part(q.k), part(p.k)]);
      this.quad([p.u, p.e, o], [q.u, q.e, o], [q.u, m(q), o], [p.u, m(p), o], undefined, [c, c, part(q.k * 0.82), part(p.k * 0.82)]);
    }
  }
  /** Upright rectangle that looks at the street. */
  face(u0: number, u1: number, y0: number, y1: number, o: number): void {
    if (u1 - u0 > 1e-4 && y1 - y0 > 1e-4) this.quad([u0, y0, o], [u1, y0, o], [u1, y1, o], [u0, y1, o]);
  }
  box(u0: number, u1: number, y0: number, y1: number, o0: number, o1: number, under = true): void {
    this.face(u0, u1, y0, y1, o1);
    this.quad([u1, y0, o1], [u1, y0, o0], [u1, y1, o0], [u1, y1, o1]);
    this.quad([u0, y0, o0], [u0, y0, o1], [u0, y1, o1], [u0, y1, o0]);
    this.quad([u0, y1, o1], [u1, y1, o1], [u1, y1, o0], [u0, y1, o0]);
    if (under) this.quad([u0, y0, o0], [u1, y0, o0], [u1, y0, o1], [u0, y0, o1]);
  }
  /** A box as it is cast and painted twenty times over: its upper and front edges are `c` metres round, and catch the light. For what one stands before. */
  block(u0: number, u1: number, y0: number, y1: number, o0: number, o1: number, under = true, c = 0.011): void {
    const l = u0 + c, r = u1 - c, t = y1 - c, f = o1 - c;
    this.face(l, r, y0, t, o1);
    this.quad([u1, y0, f], [u1, y0, o0], [u1, t, o0], [u1, t, f]); this.quad([u0, y0, o0], [u0, y0, f], [u0, t, f], [u0, t, o0]); this.quad([l, y1, f], [r, y1, f], [r, y1, o0], [l, y1, o0]);
    this.quad([l, t, o1], [r, t, o1], [r, y1, f], [l, y1, f]); this.quad([r, y0, o1], [u1, y0, f], [u1, t, f], [r, t, o1]); this.quad([u0, y0, f], [l, y0, o1], [l, t, o1], [u0, t, f]);
    this.quad([u1, t, f], [u1, t, o0], [r, y1, o0], [r, y1, f]); this.quad([u0, t, o0], [u0, t, f], [l, y1, f], [l, y1, o0]);
    // The two corners in front.
    this.quad([r, t, o1], [u1, t, f], [r, y1, f], [r, y1, f]); this.quad([u0, t, f], [l, t, o1], [l, y1, f], [l, y1, f]);
    if (under) this.quad([u0, y0, o0], [u1, y0, o0], [u1, y0, f], [u0, y0, f]);
  }
  /** A moulding: the outline runs from below to above, [o, y] with y counted from `y`. The ends are closed, or cut at 45 degrees where `mitre` is 1. `by`: how much of the paint each point keeps. */
  run(u0: number, u1: number, y: number, outline: ReadonlyArray<readonly [number, number]>, base = 0, mitre: readonly [number, number] = [0, 0], by?: readonly number[]): void {
    const [l, r] = mitre;
    for (let i = 1; i < outline.length; i++) {
      const [o0, a] = outline[i - 1]!, [o1, b] = outline[i]!;
      const low = by?.[i - 1] ?? 1, high = by?.[i] ?? 1;
      this.shaded([u0 - l * o0, y + a, base + o0], [u1 + r * o0, y + a, base + o0], [u1 + r * o1, y + b, base + o1], [u0 - l * o1, y + b, base + o1], [low, low, high, high]);
      // The cut end: from the outline straight back to the wall, so that nothing is left open between two steps.
      if (!r && o0 + o1 > 0) this.quad([u1, y + a, base + o0], [u1, y + a, base], [u1, y + b, base], [u1, y + b, base + o1], RIGHT);
      if (!l && o0 + o1 > 0) this.quad([u0, y + a, base], [u0, y + a, base + o0], [u0, y + b, base + o1], [u0, y + b, base], LEFT);
    }
  }
  /** Turned shape standing at u, o: [radius, y] from below, only the half that one can see. */
  lathe(u: number, o: number, line: ReadonlyArray<readonly [number, number]>, sides = 8): void {
    for (let k = 1; k < line.length; k++) {
      const [r0, y0] = line[k - 1]!, [r1, y1] = line[k]!, l = Math.hypot(r1 - r0, y1 - y0) || 1, up = (r0 - r1) / l, out = (y1 - y0) / l;
      for (let i = 0; i < sides; i++) {
        const a = Math.PI * (i / sides - 0.5), b = Math.PI * ((i + 1) / sides - 0.5), sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), na: P = [sa * out, up, ca * out], nb: P = [sb * out, up, cb * out];
        this.quad([u + sa * r0, y0, o + ca * r0], [u + sb * r0, y0, o + cb * r0], [u + sb * r1, y1, o + cb * r1], [u + sa * r1, y1, o + ca * r1], [na, nb, nb, na]);
      }
    }
  }
  /** Plain numbers, for the light bake (art/street/export.mjs). */
  numbers(): { position: number[]; colour: number[]; index: number[] } { return { position: this.position, colour: this.colour, index: this.index }; }
  get empty(): boolean { return this.index.length === 0; }
  geometry(): BufferGeometry {
    const g = new BufferGeometry(), n = this.position.length / 3;
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.colour), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setIndex(new BufferAttribute(n > 65535 ? new Uint32Array(this.index) : new Uint16Array(this.index), 1));
    return g;
  }
}
