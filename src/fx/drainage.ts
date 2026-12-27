import { Vector4 } from 'three';
import type { Node } from 'three/webgpu';
import { cameraPosition, cross, hash, instanceIndex, normalize, positionGeometry, renderGroup,
  select, sin, smoothstep, uniform, uniformArray, vec3, vec4 } from 'three/tsl';
import type { GameContext, LedgeSpot, Quality } from '../contracts';
import type { Air } from './air';

type V3 = Node<'vec3'>;
type V4 = Node<'vec4'>;
const duration = { landing: 21, awning: 29, cornice: 39 };

/** The sound and the picture share the last wet peak and the elapsed
 * ticks. A second shower may refill a roof before it has run dry. */
export class Drainage {
  peak = 0;
  since = 0;
  rain = 0;
  left = 0;
  private ticks = 0;
  reset() {
    this.peak = this.since = this.rain = this.left = this.ticks = 0;
  }
  step(rain: number) {
    this.rain = rain;
    if (rain > 0) {
      // While water is still arriving, the stored peak can subside
      // gradually. Time a ledge's last 21..39 s from the *end* of
      // the shower. Its 200 m taper must not use up that interval.
      this.peak = Math.max(rain, this.left + (rain - this.left) / (120 * 16));
      this.ticks = 0;
    } else if (this.peak > 0) {
      this.ticks++;
    }
    this.since = this.ticks / 120;
    this.left = this.at('cornice');
  }
  at(kind: LedgeSpot['kind']) {
    return Math.max(this.rain, this.peak * Math.max(0, 1 - this.since / duration[kind]));
  }
}

const capacity = 40;
const streams = { low: 2, medium: 3, high: 5, ultra: 7 };

/** Invert s = g t^2 / (2 + g t / V). Initially in free fall, then
 * approaching terminal speed. A drop off a parapet 24 m up takes
 * over three seconds and is no longer a metre-long stroke. */
function flightTime(distance: Node<'float'>) {
  const slow = distance.mul(0.5 / 8.9);
  return slow.add(slow.pow2().add(distance.mul(2 / 9.81)).sqrt());
}

/** A roof can span both an awning and a stair. Keep the few distinct
 * spans below it, sorted top to bottom, and intersect each path with
 * them on the card. The entries describe architecture, never particles. */
export function survey(ledges: readonly LedgeSpot[], receivers: Vector4[] = []) {
  return ledges.map(lip => {
    const id = receivers.length / 3;
    const x = lip.x - Math.sign(lip.x) * (lip.out + 0.014);
    const lower = ledges.filter(other => other.side === lip.side && other.y < lip.y &&
      other.out >= lip.out - 0.02 && Math.abs(other.at - lip.at) < (lip.width + other.width) * 0.5 - 0.02);
    lower.sort((a, b) => b.y - a.y);
    const spans: Vector4[] = [];
    for (const other of lower) {
      const offset = lip.at - other.at;
      if (spans.some(s => Math.abs(offset - s.x) + other.width / 2 <= s.y + 0.002)) continue;
      spans.push(new Vector4(offset, other.width / 2, lip.y - other.y, 0));
      if (spans.length === 3) break;
    }
    while (spans.length < 3) spans.push(new Vector4(0, -1, 0, 0));
    receivers.push(...spans);
    return { lip, id, end: 0.126 - lip.out * 0.02, x };
  });
}

/** One record per piece of architecture, never one per drop. This
 * bounded table also works on uniform-buffer-only WebGL2 devices. */
export function outlets(ctx: GameContext, air: Air) {
  const blocks = ctx.layout.blocks;
  const receivers: Vector4[] = [];
  const mapped = {
    canalGrand: survey(blocks.canalGrand.ledges ?? [], receivers),
    broomeSpring: survey(blocks.broomeSpring.ledges ?? [], receivers),
  };
  if (!receivers.length) receivers.push(new Vector4(0, -1, 0, 0));
  const spans = uniformArray<'vec4'>(receivers, 'vec4').setGroup(renderGroup);
  const upper = Array.from({length:capacity}, () => new Vector4());
  const lower = Array.from({length:capacity}, () => new Vector4());
  const top = uniformArray<'vec4'>(upper, 'vec4').setGroup(renderGroup);
  const base = uniformArray<'vec4'>(lower, 'vec4').setGroup(renderGroup);
  const start = uniform(0).setGroup(renderGroup);
  const count = uniform(0).setGroup(renderGroup);
  return {
    start,
    update(first: number, quality: Quality) {
      start.value = first;
      if (air.drains.left < 0.002) return 0;
      const camera = ctx.camera.position;
      let n = 0;
      for (const piece of ctx.pieces) {
        if (!piece.block) continue;
        const e = piece.entry.elements;
        const at = e[14]! - camera.z;
        if (at < -16 || at > piece.length + 16) continue;
        for (const {lip, id, x, end} of mapped[piece.block]) {
          if (lip.at < at - 16) continue;
          if (lip.at > at + 16 || n === capacity) break;
          const flow = air.drains.at(lip.kind);
          if (flow < 0.002 || e[13]! + lip.y < camera.y - 8) continue;
          upper[n]!.set(x + e[12]!, e[13]! + lip.y, e[14]! - lip.at, lip.width);
          lower[n]!.set(e[13]! + end, flow, id, Math.abs(at - lip.at));
          n++;
        }
      }
      count.value = n;
      return n * streams[quality];
    },
    point() {
      const index = instanceIndex.toFloat().sub(start);
      const i = index.mod(count.max(1)).toInt(), stream = index.div(count.max(1)).floor();
      const lip = top.element(i), drain = base.element(i);
      const seed = drain.z.mul(41).add(stream).add(8371).toUint();
      const a = hash(seed), b = hash(seed.add(79));
      const uv = positionGeometry.xy;
      // Keep the shortest row of the strip at the lip. The first
      // few centimetres are a runnel, the rest free fall.
      const along = a.sub(0.5).mul(lip.w.mul(0.92));
      const span = lip.y.sub(drain.x).max(0.01).toVar();
      for (let j=0; j<3; j++) {
        const receiver = spans.element(drain.z.mul(3).add(j).toInt());
        const drift = flightTime(receiver.z).pow2().mul(0.049);
        const enters = along.add(drift).sub(receiver.x).abs().lessThan(receiver.y);
        span.assign(select(enters, span.min(receiver.z), span));
      }
      const u = uv.y.oneMinus().mul(0.5);
      const distance = u.pow2().mul(span);
      const t = flightTime(distance);
      const d = t.mul(b.mul(0.046).add(0.017));
      const water = vec3(lip.x.sub(lip.x.sign().mul(d)), lip.y.sub(distance),
        lip.z.add(along).add(t.pow2().mul(0.049))).toVar();
      const view = normalize(cameraPosition.sub(water));
      const across = normalize(cross(view, vec3(0,1,0)));
      const size = b.mul(0.0014).add(0.0041).add(t.min(1.42).mul(0.0043));
      const point = water.add(across.mul(uv.x.mul(size)));
      const kit = ctx.light.kit;
      const light = kit ? (kit.scatter(water, view) as V3).mul(9.4) : vec3(0.81);
      const reach = smoothstep(10, 16, drain.w).oneMinus();
      const source = b.mul(0.63).add(a.mul(0.37));
      return { point, tint: vec4(light, drain.y.mul(reach)), data: vec4(uv.x, source, 3, distance) };
    },
  };
}

/** Successive pulses break into a main drop and a much smaller trailer.
 * Packets disappear one by one as a ledge drains. */
export function streamOpacity(data: V4, dye: V4, clock: Node<'float'>) {
  // Interpolate distance, not time. A drop accelerates continuously
  // through every row of the strip. Each packet has its own launch
  // angle and interval, even along the same stretch of copper.
  const time = flightTime(data.w.max(0));
  const rate = data.y.mul(5.2).add(4.1);
  const phase = clock.sub(time).mul(rate).add(data.y.mul(19.1));
  const pulse = phase.fract();
  const id = phase.floor().add(256).toUint();
  const size = hash(id.add(23));
  const live = smoothstep(0, 0.11, dye.w.sub(hash(id).mul(0.89)));
  const runnel = smoothstep(0.052, 0.184, time).oneMinus().mul(dye.w.pow2());
  const when = hash(id.add(483)).mul(0.44).add(0.19);
  // Shutter time is independent of how frequently the lip spills.
  const elapsed = pulse.sub(when).div(rate);
  const main = smoothstep(0.0016, size.mul(0.0062).add(0.0041), elapsed.abs()).oneMinus();
  const tail = smoothstep(0, 0.0042, elapsed.sub(0.016).abs()).oneMinus().mul(size);
  const free = smoothstep(0, 0.81, time);
  const lateral = hash(id.add(938)).sub(0.5).mul(1.15).mul(free);
  const width = data.x.add(sin(phase.mul(7)).mul(0.084)).sub(lateral).abs();
  const film = smoothstep(0.01, free.mul(-0.15).add(0.54), width).oneMinus();
  const spray = main.add(tail).mul(live).mul(size.mul(0.47).add(0.28));
  return film.mul(spray.max(runnel.mul(0.52)));
}
