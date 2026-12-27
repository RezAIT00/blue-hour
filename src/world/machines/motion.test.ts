import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import type { HazardSpec } from '../../contracts';
import { models, rotorPhase } from './motion';

const period = 2 * Math.PI * Math.sqrt(11 / 9.81);
const h = { id: 3, kind:'hoist', at:60, x:0, y:5, side:'right', travel:0.9, period, phase:0, size:1, seed:2, anchor:null } as HazardSpec;
const hoist = models.find(m => m.kind === 'hoist')!;

describe('street machinery', () => {
  it('brakes a struck drone without a jump and rewinds through the strike', () => {
    const t=11.25;
    const phase=(elapsed:number)=>rotorPhase(t+elapsed,t);
    expect(phase(0)).toBe(rotorPhase(t));
    expect((phase(.000001)-phase(0))/.000001).toBeCloseTo(107,2);
    expect(phase(.07)-phase(0)).toBeGreaterThan(phase(.14)-phase(.07));
    expect(phase(.14)).toBeCloseTo(phase(9),10);
    expect(phase(.14)).toBeGreaterThan(phase(.07));
    expect(phase(-3)).toBe(rotorPhase(t-3));
    expect(rotorPhase(t+1)).toBeGreaterThan(phase(1));
  });

  it('has six hazards that work before init and cover moving solids even when time runs backwards', () => {
    expect(models).toHaveLength(6);
    const c = { low:0, high:0 }, p = new Vector3();
    for (const m of models) {
      const spec: HazardSpec = { ...h, kind:m.kind, size:0.92, side:'left' };
      const pose = m.parts.map(() => new Matrix4());
      m.pose(spec, 2.1, pose);
      const first = pose.map(x => x.clone());
      for (let i=37; i>=0; i--) {
        const t = i * 0.2;
        m.closed(spec, t, c);
        m.pose(spec, t, pose);
        let lo = Infinity, hi = -Infinity;
        for (const s of m.shapes) {
          const frame = pose[s.part]!;
          if (s.kind === 'box') {
            for (let j=0;j<8;j++) {
              p.set(j&1 ? 1:-1, j&2 ? 1:-1, j&4 ? 1:-1).multiply(s.b);
              if (s.turn) p.applyQuaternion(s.turn);
              const y = p.add(s.a).applyMatrix4(frame).y;
              lo = Math.min(lo, y);
              hi = Math.max(hi, y);
            }
          } else {
            for (const point of [s.a,s.b]) {
              const y = p.copy(point).applyMatrix4(frame).y;
              lo = Math.min(lo,y-s.radius);
              hi = Math.max(hi,y+s.radius);
            }
          }
        }
        expect(lo).toBeCloseTo(c.low, 9);
        expect(hi).toBeCloseTo(c.high, 9);
      }
      m.pose(spec, 2.1, pose);
      expect(pose).toEqual(first);
    }
  });
  it('keeps pin, rope, swivel and load together over a whole pendulum period', () => {
    const m = [new Matrix4(),new Matrix4()], pin = new Vector3(0,16,0);
    for (let i=0; i<=120; i++) {
      hoist.pose(h, period*i/120, m);
      const centre = new Vector3().setFromMatrixPosition(m[0]!);
      expect(centre.distanceTo(pin)).toBeCloseTo(11,10);
      expect(new Vector3(0,1,0).applyMatrix4(m[1]!).distanceTo(pin)).toBeLessThan(1e-10);
      const swivel = new Vector3(0,2.11,0).applyMatrix4(m[0]!);
      expect(swivel.distanceTo(new Vector3().setFromMatrixPosition(m[1]!))).toBeLessThan(1e-10);
      if (i%30===0) expect(centre.x).toBeCloseTo(0.9*Math.sin(Math.PI*i/60),9);
    }
  });
  it('keeps the signal clamped to the surveyed wire at maximum travel', () => {
    const signal = models.find(x => x.kind === 'trafficLight')!;
    const pose = signal.parts.map(() => new Matrix4());
    const a = {name:'wire', at:5, x:7.62, y:8.2, side:'right' as const, for:[signal.kind]};
    const spec = {...h, kind:signal.kind, travel:.4, anchor:a};
    const pin = new Vector3(0,a.y-.37,0);
    for (let i=0; i<100; ++i) {
      signal.pose(spec, i*.1, pose);
      expect(new Vector3(0,1,0).applyMatrix4(pose[1]!).distanceTo(pin)).toBeLessThan(1e-10);
      const top = new Vector3(0,.96,0).applyMatrix4(pose[0]!);
      expect(top.distanceTo(new Vector3().setFromMatrixPosition(pose[1]!))).toBeLessThan(1e-10);
    }
  });
  it('keeps a low stage between the kerbs without shortening its stroke', () => {
    const stage=models.find(x=>x.kind==='gondola')!;
    const pose=[new Matrix4()], closed={low:0,high:0};
    const low={...h,kind:stage.kind,y:1.529,travel:.55};
    for(let i=0;i<=120;++i){
      const t=period*i/120;
      stage.pose(low,t,pose);
      stage.closed(low,t,closed);
      const e=pose[0]!.elements;
      expect(e[0]*2.601).toBeLessThan(1.87);
      expect(e[0]).toBeCloseTo(.716,9);
      expect(e[13]).toBeCloseTo(low.y+.55*Math.sin(i*Math.PI/60)*(.8+.2*Math.sin(i*Math.PI/60)**2),9);
      expect(closed.low).toBeCloseTo(e[13]-.679,9);
      expect(closed.high).toBeCloseTo(e[13]+.679,9);
    }
    stage.pose({...low,y:4.6},0,pose);
    expect(pose[0]!.elements[0]).toEqual(1);
  });
  it('slows the winch to a stop and reverses at both ends', () => {
    const m = [new Matrix4()];
    const stage = models.find(x => x.kind === 'gondola')!;
    const y = (t:number) => { stage.pose(h,t,m); return m[0]!.elements[13]; };
    for(const sign of [-1,1]) {
      const t = period*(2-sign)/4;
      expect(y(t)).toBeCloseTo(h.y + sign*h.travel,9);
      expect(Math.abs(y(t)-y(t+0.001))).toBeLessThan(1e-6);
      expect(y(t-0.001)).toBeCloseTo(y(t+0.001),10);
    }
  });
});

it('moves only the wet cloth on the original scaffold capsule, on either kerb',()=>{
  const pole=models.find(m=>m.kind==='scaffoldPole')!;
  expect(pole.parts).toEqual(['ledger','rag']);
  expect(pole.shapes).toHaveLength(1);
  const bar=pole.shapes[0]!;
  expect(bar.a.toArray()).toEqual([-1.289,0,0]);
  expect(bar.b.toArray()).toEqual([4.983,0,0]);
  expect(bar.radius).toEqual(.069);
  const pose=[new Matrix4(),new Matrix4()], c={low:0,high:0};
  for(const side of ['left','right'] as const){
    const spec={...h,kind:pole.kind,side,phase:.139};
    const sign=side==='left'?-1:1;
    const fixed=new Matrix4().makeScale(sign,1,sign).setPosition(0,h.y,0);
    const tip=new Vector3(-1.16,-.096,.033);
    pole.pose(spec,0,pose);
    const start=tip.clone().applyMatrix4(pose[1]!);
    let peak=0;
    for(let j=0;j<=84;j++){
      const t=2.8*j/84;
      pole.pose(spec,t,pose);
      pole.closed(spec,t,c);
      expect(pose[0]).toEqual(fixed);
      expect(c).toEqual({low:h.y-.069,high:h.y+.069});
      const now=tip.clone().applyMatrix4(pose[1]!);
      peak=Math.max(peak,now.distanceTo(start));
      if(j===84)expect(now.distanceTo(start)).toBeLessThan(1e-10);
    }
    expect(peak).toBeGreaterThan(.01);
    expect(peak).toBeLessThan(.026);
  }
});
