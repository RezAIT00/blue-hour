/**
 * What she flies into gives way: a sign swings on its pins, a load sways on its rope, a gondola rocks in its cables, a drone is knocked out of the air.
 * From the first blow on, a kind's `pose` carries this too. Everybody who draws, hears or meets it asks the same `pose`, so what she lies on is what one sees.
 * Still pure: the same blow and time give the same places. Without a blow nothing is changed. Owner: O5.
 */
import { Matrix4, Vector3 } from 'three';
import type { HazardKind, HazardModel, HazardSpec } from '../contracts';

/** Of the world, and of the fall: whatever falls keeps company with her. */
const G = 9.81, FALL = 18;
interface Blow { spec: HazardSpec; time: number; push: number; through: boolean }
const blows: Blow[] = [], changed = new WeakSet<HazardModel>();
const turn = new Matrix4(), back = new Matrix4(), at = new Vector3();

/** How far it gives, in radians or metres, as a swing that dies away. It begins at rest, where it was hit, and first goes away from her. */
const swing = (t: number, most: number, faster: number, dies: number) => most * Math.exp(-t / dies) * Math.sin(faster * t);
/** Round a line across the street at height `y`, lower parts away from her. */
const rock = (out: ReadonlyArray<Matrix4>, parts: number, y: number, angle: number) => {
  turn.makeRotationX(angle).setPosition(0, y - y * Math.cos(angle), -y * Math.sin(angle));
  for (let i = 0; i < parts; i++) out[i]!.premultiply(turn);
};
/** Where the rope or lead of part 1 ends. The grey things have none. */
const top = (h: HazardSpec, out: ReadonlyArray<Matrix4>, parts: number) => (parts > 1 ? out[1]!.elements[5]! + out[1]!.elements[13]! : (h.anchor?.y ?? 16.5));

/** `out` may hold more matrices than this kind has parts. */
type Gives = (h: HazardSpec, t: number, push: number, out: ReadonlyArray<Matrix4>, parts: number, through: boolean) => void;
/** Metres from the middle of the lane to the post that holds the tube. */
const COUPLER = 4.6;
const GIVES: Partial<Record<HazardKind, Gives>> = {
  /** Forty kilograms of sheet steel on two pins, as high above its middle as S2 hangs it. */
  hangingSign: (h, t, push, out) => rock(out, 1, h.y + 0.884 * h.size, swing(t, Math.min(0.5, 0.048 * push), 3.2, 1.9)),
  /** The rope is as long as S3 draws it: it ends in the sheave, that stays where it is. */
  hoist: (h, t, push, out, parts) => {
    const y = top(h, out, parts), long = Math.max(2, y - h.y), w = Math.sqrt(G / long);
    rock(out, parts, y, swing(t, Math.min(0.2, (0.13 * push) / (w * long)), w, 7));
  },
  trafficLight: (h, t, push, out, parts) => {
    const y = top(h, out, parts), long = Math.max(0.8, y - h.y), w = Math.sqrt(G / long);
    rock(out, parts, y, swing(t, Math.min(0.55, (0.3 * push) / (w * long)), w, 2.6));
  },
  /** Its cables are drawn straight down, so it rocks about the line they hold it by. */
  gondola: (h, t, push, out) => rock(out, 1, out[0]!.elements[13]! + 0.54 * h.size, swing(t, Math.min(0.16, 0.013 * push), 3.9, 1.3)),
  /** A tube in a coupler at the kerb. Whoever runs into it turns it away like a gate, until the coupler holds again: nobody stays hanging between it and her own arm. When she flies on through it, it only trembles. */
  scaffoldPole: (h, t, push, out, parts, through) => {
    const x = (h.side === 'right' ? COUPLER : -COUPLER) * h.size, away = Math.min(1, 0.25 + 0.06 * push);
    const a = (swing(t, Math.min(0.012, 0.0009 * push), 31, 0.24) + (through ? 0 : away * (1 - Math.exp(-4.2 * t)))) * (h.side === 'right' ? -1 : 1);
    turn.makeRotationY(a).setPosition(x - x * Math.cos(a), 0, x * Math.sin(a));
    for (let i = 0; i < parts; i++) out[i]!.premultiply(turn);
  },
  /** Three and a half tonnes on springs. */
  tailLift: (_, t, push, out, parts) => {
    const z = swing(t, Math.min(0.03, 0.0026 * push), 10, 0.3);
    for (let i = 0; i < parts; i++) out[i]!.elements[14]! -= z;
  },
  /** Turns over once, falls ahead of her, jumps twice and slides to a stop. */
  drone: (h, t, push, out) => {
    const m = out[0]!, rest = 0.27 * h.size, ahead = Math.max(2, 0.55 * push);
    at.setFromMatrixPosition(m);
    const high = Math.max(0.01, at.y - rest), falls = (-0.6 + Math.sqrt(0.36 + 2 * FALL * high)) / FALL, down = Math.min(1, t / falls);
    let y = rest + high - 0.6 * t - 0.5 * FALL * t * t, z = -ahead * Math.min(t, falls);
    if (t > falls) {
      let s = t - falls, up = 0.2 * (0.6 + FALL * falls);
      z -= (ahead / 3.4) * (1 - Math.exp(-3.4 * s));
      while (up > 0.4 && s > (2 * up) / FALL) { s -= (2 * up) / FALL; up *= 0.35; }
      y = rest + (up > 0.4 ? Math.max(0, up * s - 0.5 * FALL * s * s) : 0);
    }
    back.makeRotationX(-2 * Math.PI * down).multiply(turn.makeRotationY(0.9 * down * ((h.seed & 1) * 2 - 1)));
    m.setPosition(0, 0, 0).premultiply(back).setPosition(at.x, y, at.z + z);
  },
};

/** She hit it at this second of the run, so many metres above the road. `against`: how hard along the street, metres a second. `pace`: how fast she was. `through`: Second Skin forgives it and she flies on. */
export function strike(model: HazardModel, spec: HazardSpec, time: number, height: number, against: number, pace: number, through = false) {
  const gives = GIVES[model.kind];
  // Near its pins a sign hardly turns.
  const push = model.kind === 'drone' ? pace : model.kind === 'scaffoldPole' && !through ? Math.max(against, 0.75 * pace) : // she goes on with half her pace: it has to be faster than she is
    model.kind === 'hangingSign' ? against * Math.min(1, Math.max(0, (spec.y + 0.884 * spec.size - height) / 1.1)) : against;
  if (!gives || push < 0.5) return;
  if (!changed.has(model)) {
    changed.add(model);
    const pose = model.pose;
    (model as { pose: HazardModel['pose'] }).pose = (h, t, out) => {
      for (let i = blows.length - 1; i >= 0; i--) {
        const b = blows[i]!;
        if (b.spec !== h || t <= b.time || out.length < model.parts.length) continue;
        pose(h, model.kind === 'drone' ? b.time : t, out);
        return gives(h, t - b.time, b.push, out, model.parts.length, b.through);
      }
      pose(h, t, out);
    };
  }
  blows.push({ spec, time, push, through });
}
/** It lies in the road and nobody has to look out for it any more. */
export const fallen = (h: HazardSpec) => {
  if (h.kind === 'drone') for (let i = 0; i < blows.length; i++) if (blows[i]!.spec === h) return true;
  return false;
};
/** Metres that it may be away from where it stood, once it has been hit: who looks for what is near her has to look that much farther. */
export const strayed = (h: HazardSpec): number => {
  for (let i = 0; i < blows.length; i++) if (blows[i]!.spec === h) return h.kind === 'scaffoldPole' && !blows[i]!.through ? 5.2 * h.size : 1;
  return 0;
};
/** A new run. */
export const unstruck = () => { blows.length = 0; };
