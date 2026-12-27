import { Matrix4, Vector3 } from 'three';
import type { HazardModel, HazardSpec, SolidShape, Surface } from '../../contracts';

type Triple = [number,number,number];
const box = (part: number, a: Triple, b: Triple, surface: Surface = 'steel'): SolidShape =>
  ({ kind:'box', part, a:new Vector3(...a), b:new Vector3(...b), radius:0, surface });
const cycle = (h: HazardSpec,t: number) => Math.PI * 2 * (h.phase + (h.period > 0 ? t / h.period : 0));
const side = (h: HazardSpec) => h.side === 'right' ? 1 : -1;
const wall = (h: HazardSpec) => (h.anchor?.x ?? side(h) * 7.52) + side(h) * .105 - h.x;

/** Rotate along the piece from start to end. Both lengths may change with the address.
 * No negative scale when the shop is on the other side of the street. */
function span(m: Matrix4, x: number, y: number, endX: number, endY: number, s: number) {
  const dx = endX - x, dy = endY - y, inv = s / (Math.hypot(dx,dy) || 1);
  m.set(dx,-dy*inv,0,x, dy,dx*inv,0,y, 0,0,s,0, 0,0,0,1);
}

function model(kind: 'hangingSign' | 'awning', parts: string[], shapes: SolidShape[],
               pose: HazardModel['pose'], laneParts: number): HazardModel {
  const matrices = parts.map(() => new Matrix4());
  return {
    kind, parts, shapes, pose, effect:kind === 'awning' ? 'graze' : 'solid',
    // Project the tilted collision boxes onto Y. The mounting plates on the wall
    // and the fixed rear portion of the canvas are outside the flight corridor.
    closed(h,t,out) {
      pose(h,t,matrices);
      out.low = Infinity;
      out.high = -Infinity;
      for (let i = 0; i < shapes.length; i++) {
        const { part, a, b } = shapes[i];
        if (part >= laneParts) continue;
        const e = matrices[part].elements;
        const y = e[1]*a.x + e[5]*a.y + e[9]*a.z + e[13];
        const span = Math.abs(e[1])*b.x + Math.abs(e[5])*b.y + Math.abs(e[9])*b.z;
        out.low = Math.min(out.low,y-span);
        out.high = Math.max(out.high,y+span);
      }
    },
  };
}

const sign = model('hangingSign',['blade','arm','shoe'],[
  box(0,[0,0,0],[1.075,.695,.057]),
  box(0,[-.81,.783,0],[.032,.087,.024]),
  box(0,[ .81,.783,0],[.032,.087,.024]),
  box(1,[.5,0,0],[.497,.052,.052]),
  box(2,[.5,0,0],[.5,.046,.094]),
],(h,t,out) => {
  const a = h.travel * Math.sin(cycle(h,t)), s = h.size, reach = side(h)*s;
  const pivot = h.y + .884*s, at = wall(h);
  const c = Math.cos(a)*s, d = Math.sin(a)*s;
  // The eyes stay exactly on the pin, even at the end of the swing.
  out[0].set(s,0,0,0, 0,c,-d,pivot-.884*c, 0,d,c,-.884*d, 0,0,0,1);
  span(out[1],-1.04*reach,pivot,at,pivot,s);
  const anchor = h.anchor?.y ?? pivot;
  span(out[2],at-.045*reach,Math.min(anchor,pivot)-.21*s,
              at-.045*reach,Math.max(anchor,pivot)+.21*s,s);
},2);

const awning = model('awning',['fly','hem','canopy'],[
  box(0,[-1.07,0,0],[1.046,.033,1.373],'cloth'),
  box(1,[0,-.126,0],[.028,.107,1.353],'cloth'),
  box(2,[.5,0,0],[.498,.033,1.373],'cloth'),
],(h,t,out) => {
  const phase = cycle(h,t), s = h.size, dir = side(h);
  const x = 1.07*s*dir, y = h.y + .235*s;
  // Two hinges. The loose end is driven in metres. The frayed valance lags,
  // lifts on the return and hangs vertically again as the wind drops.
  const fall = .238*s + h.travel * Math.sin(phase);
  const d = fall / 2.14, c = Math.sqrt(Math.max(.01,s*s-d*d));
  out[0].set(c*dir,-d*dir,0,x, d,c,0,y, 0,0,dir*s,0, 0,0,0,1);
  const flap = Math.atan2(d,c) + Math.min(.62,h.travel*1.9)*Math.sin(phase-.82);
  const u = Math.cos(flap)*s, v = Math.sin(flap)*s;
  out[1].set(u*dir,-v*dir,0,x-dir*c*2.14, v,u,0,y-fall, 0,0,s*dir,0, 0,0,0,1);
  span(out[2],x,y,wall(h),h.anchor?.y ?? y+1.26*s,s);
},2);

export const hanging = [sign,awning] as const;
