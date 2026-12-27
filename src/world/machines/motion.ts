import { Matrix4, Quaternion, Vector3 } from 'three';
import type { HazardKind, HazardModel, HazardSpec, SolidShape, Surface } from '../../contracts';

const TAU = 2 * Math.PI;
const G = 9.81;
type V = [number, number, number];
type Pose = HazardModel['pose'];
const cycle = (h: HazardSpec, t: number) => TAU * (h.phase + (h.period > 0 ? t / h.period : 0));
const box = (centre: V, half: V, surface: Surface = 'steel', part = 0): SolidShape =>
  ({ kind: 'box', part, a: new Vector3(...centre), b: new Vector3(...half), radius: 0, surface });
const rod = (a: V, b: V, radius: number, part = 0, surface: Surface = 'steel'): SolidShape =>
  ({ kind: 'capsule', part, a: new Vector3(...a), b: new Vector3(...b), radius, surface });
const side = (h: HazardSpec) => h.side === 'right' ? 1 : -1;
// Six inscribed bars give a flat round swept volume without the thick ball of a capsule end.
function disc(centre: V, axis: 'x' | 'y', halfWidth: number, reach: number, surface: Surface) {
  const normal = axis === 'x' ? new Vector3(1,0,0) : new Vector3(0,1,0);
  const half: V = axis === 'x' ? [halfWidth, 0.268*reach, reach] : [0.268*reach, halfWidth, reach];
  return [0, 1, 2, 3, 4, 5].map(i=>({
    ...box(centre, half, surface), turn: new Quaternion().setFromAxisAngle(normal, i*Math.PI/6),
  }));
}

function model(kind: HazardKind, parts: string[], shapes: SolidShape[], pose: Pose): HazardModel {
  const matrices = parts.map(() => new Matrix4()), turned = new Matrix4();
  const turns = shapes.map(s=>s.turn ? new Matrix4().makeRotationFromQuaternion(s.turn) : null);
  return {
    kind, parts, shapes, effect: 'solid', pose,
    // Project the very same moving solids onto world Y, including the corners of the tilted load.
    closed(h, time, out) {
      pose(h, time, matrices);
      let low = Infinity, high = -Infinity;
      for (let i = 0; i < shapes.length; ++i) {
        const { part, a, b, kind: type, radius } = shapes[i]!;
        const e = matrices[part]!.elements;
        const y = a.x * e[1] + a.y * e[5] + a.z * e[9] + e[13];
        if (type === 'box') {
          const turn = turns[i];
          const q = turn ? turned.multiplyMatrices(matrices[part]!,turn).elements : e;
          const r = Math.abs(b.x * q[1]) + Math.abs(b.y * q[5]) + Math.abs(b.z * q[9]);
          low = Math.min(low, y - r);
          high = Math.max(high, y + r);
        } else {
          const end = b.x * e[1] + b.y * e[5] + b.z * e[9] + e[13];
          low = Math.min(low, y - radius, end - radius);
          high = Math.max(high, y + radius, end + radius);
        }
      }
      out.low = low;
      out.high = high;
    },
  };
}

// A right-handed frame, rolled about the street axis and then twisted about the LOCAL Y axis.
// The swivel stays on the rope even when the load is late following a change of direction.
function hang(m: Matrix4, x: number, y: number, angle: number, yaw: number, size: number) {
  const s = Math.sin(angle), c = Math.cos(angle), u = Math.sin(yaw), v = Math.cos(yaw);
  m.set(c*v*size, -s*size, c*u*size, x,
        s*v*size,  c*size, s*u*size, y,
         -u*size,  0,        v*size, 0,
               0,  0,             0, 1);
}

/** Anchor is the sheave, not the hook. If there is no surveyed front, period encodes the drop to the centre of mass. */
export function drop(h: HazardSpec) {
  const a = h.anchor;
  return Math.max(2.55 * h.size, a ? a.y - h.y : h.period > 0 ? G * (h.period / TAU) ** 2 : 16.5 - h.y);
}

const cargo = [
  box([0, 0, 0], [1.095, 0.789, 0.831], 'timber'),
  rod([0, 1.81, 0], [0, 2.11, 0], 0.071),
  rod([0, 0, 0], [0, 1, 0], 0.012, 1),
];
for (const x of [-1, 1]) for (const z of [-1, 1]) {
  cargo.push(rod([x * 0.699, 0.796, z * 0.833], [x * 0.049, 1.834, z * 0.038], 0.023, 0, 'cloth'));
}
const hoist = model('hoist', ['load', 'rope'], cargo, (h, t, out) => {
  const length = drop(h), amplitude = Math.asin(Math.min(0.55, h.travel / length));
  const phase = Math.sqrt(G / length) * t + TAU * h.phase;
  const angle = amplitude * Math.sin(phase);
  const yaw = side(h) * (0.094 + Math.min(0.19, 1.48 * amplitude) * Math.sin(phase - 0.58));
  const s = Math.sin(angle), c = Math.cos(angle), top = h.y + length;
  hang(out[0]!, length * s, top - length * c, angle, yaw, h.size);
  // With the one-matrix grey game the rope isn't tested. In the full game Y runs from the hook to the pin.
  const rope = out[1];
  if (rope) {
    const free = length - 2.11 * h.size;
    rope.set(c, -s*free, 0, s*free,
             s,  c*free, 0, top - c*free,
             0,       0, 1, 0,
             0,       0, 0, 1);
  }
});

// A low cleaning stage must fit between the vans (nearest body at
// |x| = 1.945 m). Choose the deck once for the whole travel of the winch.
// The trolley spacing and lifting eyes on the basket share this scale.
export function stageSpan(h:HazardSpec) {
  return h.y - Math.abs(h.travel) - .701*h.size < 2.25 ? Math.min(.716,h.size) : h.size;
}
const gondola = model('gondola', ['stage'], [
  box([0, 0, 0], [2.574, 0.679, 0.479]),
], (h, t, out) => {
  // The brake eases in at both limits, with a nearly constant winch speed in between.
  const s = Math.sin(cycle(h, t));
  const y = h.y + h.travel * s * (0.8 + 0.2 * s * s);
  out[0]!.makeScale(stageSpan(h), h.size, h.size).setPosition(0, y, 0);
});

const scaffoldPole = model('scaffoldPole', ['ledger','rag'], [
  rod([-1.289, 0, 0], [4.983, 0, 0], 0.069),
], (h, t, out) => {
  out[0]!.makeScale(side(h)*h.size, h.size, side(h)*h.size).setPosition(0, h.y, 0);
  // A damp cloth stays tight against the bundle. A gust shifts the
  // loose hem about a centimetre round it without changing the reach.
  const a=TAU*(t/2.8+h.phase);
  out[1]?.makeRotationX(.095*Math.sin(a)+.031*Math.sin(3*a+.8)).premultiply(out[0]!);
});

const boomLength = Math.sqrt(1.28*1.28 + 0.475*0.475);
const ease = (n:number) => n<=0?0:n>=1?1:n*n*n*(10+n*(6*n-15));
// A parallel lift. The heavy links have a fixed radius about their trunnions,
// the tray stays level and only the piston slides through the cylinder gland.
// The highest point stays on the van body. O5 can use a held "over" passage.
const tailLift = model('tailLift', ['chassis','deck','links','barrel','rod'], [
  box([0, 0.49, -2.174], [1.174, 1.129, 2.165]),
  box([0, 0.5, 0.013], [1.067, 1.019, 0.003]),
  box([.124,-.193,.033],[.212,.054,.015]),
  box([0,-.395,.021],[.617,.008,.011]),
  box([0, -0.555, 0.041], [1.087, 0.034, 0.014]),
  box([0, 1.578, 0.041], [1.087, 0.034, 0.014]),
  box([0, -0.42, 0.681], [.817, 0.049, .48],'steel',1),
  box([0, -0.42, 1.392], [1.154, 0.049, .197],'steel',1),
  box([0, -0.79, -2.27], [1.025, 0.178, 2.19]),
  box([0, -0.005, -5.49], [1.055, 1.012, 1.105]),
  box([0, -0.963, 0.058], [.791, 0.081, 0.086]),
  box([0, -.281, -6.627],[.559,.25,.008]),
  box([0, -0.719, -6.49], [1.057, 0.092, 0.146]),
  ...[-1, 1].flatMap((s) => [
    rod([s*1.092,0,0],[s*1.092,0,boomLength],.057,2),
    rod([s*.919,0,0],[s*.919,0,.698],.042,3),
    rod([s*.919,0,-.65],[s*.919,0,0],.035,4),
    rod([s*.806,-.46,1.096],[s*1.092,-.46,1.096],.024,1),
    rod([s*.806,-.52,.9],[s*.919,-.52,.9],.018,1),
    box([s*.919,-.495,.062],[.054,.056,.043]),
    box([s*1.049,-.919,-.184],[.046,.075,.059]),
    box([s*1.148, .49, .024], [.023, 1.129, .01]),
    box([s*1.138, .462, -6.274], [.069,.205,.044]),
    box([s*.907,-1.119,-.733],[.15,.206,.004]),
    box([s*.925,-.855,-1.2],[.189,.193,.46]),
    ...[-1.2, -5.73].flatMap((z) => disc([s*.907, -1.08, z], 'x', .175, .388, 'rubber')),
  ]),
], (h, t, out) => {
  const k=h.size;
  out[0]!.makeScale(k,k,k).setPosition(0,h.y,0);
  if(!out[1])return;
  const phase=t/10.4+h.phase, u=phase-Math.floor(phase);
  const dy=-.903*(ease((u-.125)/.274)-ease((u-.605)/.274));
  const reach=.475+dy, run=Math.sqrt(boomLength*boomLength-reach*reach), dz=run-1.28;
  out[1]!.makeScale(k,k,k).setPosition(0,h.y+dy*k,dz*k);
  const c=run/boomLength, s=reach/boomLength;
  out[2]!.set(k,0,0,0, 0,k*c,k*s,h.y-.935*k, 0,-k*s,k*c,-.184*k, 0,0,0,1);
  // The high fixed cylinder pin gives a monotone stroke throughout the lift.
  const y=-.025+dy, z=.806+dz, r=k/Math.sqrt(y*y+z*z);
  out[3]!.set(k,0,0,0, 0,z*r,y*r,h.y-.495*k, 0,-y*r,z*r,.094*k, 0,0,0,1);
  out[4]!.set(k,0,0,0, 0,z*r,y*r,h.y+(-.52+dy)*k, 0,-y*r,z*r,(.9+dz)*k, 0,0,0,1);
});

/** Integral of the motor speed. The brake takes 140 ms to stop the blades.
 * Use simulated time so a slow or rewound replay has the same blade angles. */
export function rotorPhase(t:number, failedAt?:number) {
  if(failedAt===undefined||t<=failedAt)return 107*t;
  const u=Math.min(1,(t-failedAt)/.14);
  return 107*(failedAt+.14*u*(1-u+u*u/3));
}

const drone = model('drone', ['airframe'], [
  box([0, 0.08, 0], [0.267, 0.118, 0.337]),
  box([0, -0.173, 0], [0.243, 0.098, 0.26], 'cardboard'),
  ...[-1, 1].flatMap((s) => [-1, 1].flatMap((d) => {
    const x=s*.505, z=d*.361;
    return [
      ...disc([x,.129,z],'y',.029,.237,'steel'),
      rod([x,.09,z],[x,.188,z],.033),
    ];
  })),
], (h, t, out) => {
  const a = cycle(h, t), dx = 0.39 * h.travel * Math.cos(a);
  const y = h.y + h.travel * Math.sin(a);
  const w = h.period > 0 ? TAU / h.period : 0;
  // Bank in the direction of the required lateral acceleration, including a small drag correction.
  const bank = Math.atan2(w*w*dx + 0.27*w*h.travel*Math.sin(a), Math.max(4, G - w*w*(y - h.y)));
  hang(out[0]!, dx, y, bank, 0.13 * h.travel * Math.sin(a), h.size);
});

/** The wire sags between anchors, with the pendant clamped at its low point. */
export const pendant = (h: HazardSpec) => Math.max(1.04*h.size, (h.anchor?.y ?? 0) - 0.37 - h.y);
const trafficLight = model('trafficLight', ['head', 'lead'], [
  rod([0, 0, 0], [0, 1, 0], 0.01, 1),
  box([0, 0, -0.031], [0.208, 0.561, 0.146], 'castIron'),
  box([0, 0.767, 0], [0.035, 0.169, 0.035]),
  box([0, .926, 0],[.113,.029,.047]),
  ...[-0.37, 0, 0.37].flatMap(y => [
    box([0, y, .121], [.124,.124,.032], 'glass'),
    box([0, y, .128], [.15,.065,.006]),
    box([0, y, .128], [.065,.15,.006]),
    box([0, y + .124, .211], [.115,.021,.091], 'castIron'),
    ...[-1,1].map(s=>box([s*.136,y+.054,.212],[.012,.047,.091], 'castIron')),
  ]),
], (h, t, out) => {
  const length = pendant(h);
  const a = Math.min(0.38, h.travel / length) * Math.sin(cycle(h, t));
  const c = Math.cos(a), s = Math.sin(a), k = h.size;
  out[0]!.set(k, 0, 0, 0,
              0, c*k, -s*k, h.y + length*(1-c),
              0, s*k,  c*k, -length*s,
              0, 0, 0, 1);
  const free = length - 0.96*k;
  out[1]?.set(1, 0, 0, 0,
              0, c*free, -s, h.y + length - c*free,
              0, s*free,  c, -s*free,
              0, 0, 0, 1);
});

export const models = [hoist, gondola, scaffoldPole, tailLift, drone, trafficLight];
