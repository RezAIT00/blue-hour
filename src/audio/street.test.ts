import { expect, test } from 'vitest';
import type { GameContext, PersonNear } from '../contracts';
import { newFrame, readFrame } from './frame';
import { Street } from './street.mjs';
import { Rain } from './rain.mjs';

test('crossings leave time for complete passes behind the buildings', () => {
  const lane=new Street(48000);
  lane.reset(23);
  const s={ ...newFrame(), speed:18, wet:1 }, car=lane.car;
  let visible=0, hidden=0;
  for(let i=0;i<60*120;i++){
    s.crossing=(i*.3)%180-90;
    s.open=Math.abs(s.crossing)<16 ? 1 : 0;
    const active=car.active, across=car.across;
    lane.tune(s,1/60);
    if(!active && car.active) car.across ? visible++ : hidden++;
    if(active && car.active && car.across!==across) throw Error('car interrupted');
  }
  expect(visible).toBe(12);
  expect(hidden).toBeGreaterThan(2);
  expect(hidden).toBeLessThan(visible);
});

test('wet tyres cross the picture with S3’s saloon even while the clock runs slowly', () => {
  const lane=new Street(48000);
  for (const crossingSign of [-1,1]) {
    lane.reset(47);
    const s={ ...newFrame(), crossingSign, flying:true, speed:12, wet:1 };
    for(const ahead of [47,38,32,27,17]) {
      s.crossing=-ahead;
      lane.frame(s);
      let l=0, r=0;
      for(let i=0;i<30;i++) {
        lane.tune(s,128/48000);
        for(let j=0;j<128;j++) {
          lane.sample();
          l+=lane.left**2; r+=lane.right**2;
        }
      }
      const x=crossingSign*.64*(32-ahead);
      if (Math.abs(x)>=9) expect(l+r).toBe(0);
      else {
        expect(l+r).toBeGreaterThan(.001);
        expect(Math.sign(r-l)).toBe(x===0 ? 0 : Math.sign(x));
      }
    }
  }
});

test('a broad ledge spanning several bins keeps exactly its own cutoff and side', () => {
  const ledge = { kind:'landing', side:'left', at:36, width:26, y:1.25, out:1 };
  const plan = { fronts:{ left:-8,right:8 }, ledges:[ledge] };
  const ctx = {
    courier:{ altitude:0 }, interpolated:{ distance:0, position:{x:0} },
    pieces:[{block:'canalGrand',startDistance:0,length:84}],
    layout:{blocks:{canalGrand:plan}}, run:{phase:'flying',rain:1},
    air:{downwash:{strength:0},wind:{x:0,z:0}}, light:{rain:1,wetness:1},
  } as unknown as GameContext;
  const f = newFrame();
  for (let d=0;d<84;d+=.125) {
    Object.assign(ctx.interpolated,{distance:d});
    readFrame(f,ctx,d);
    const gap=Math.max(0,Math.abs(d-36)-13);
    expect(f.landing).toBe(gap>=5.5 ? 0 : -((1-gap*gap/30.25)**2));
  }
});

test('follows the same ledge, walker, window and rain as the picture', () => {
  const a = newFrame(), at = 37, person: PersonNear = { id: 17, ahead: 0, x: -6, gait: .4, glance: 0, shoe: 1, umbrella: false };
  const point = { at, side: 'right', y: 3, width: 3, out: 1.2 };
  const folded = { ...point, kind: 'awning', side: 'left', out: .28 };
  const plan = { fronts: {left:-8, right:8}, ledges: [folded, { ...point, kind:'landing' }] };
  const window = { id: 9, at:337, state:'open', hatch:{ ...point, side:'left' } };
  const ctx = {
    courier:{ altitude:1.75 }, interpolated:{ distance:337, position:{x:0} }, people:[person],
    pieces:[{block:'broomeSpring',startDistance:300,length:84,deliveries:[window]}],
    layout:{blocks:{canalGrand:plan,broomeSpring:plan}}, run:{phase:'flying',rain:.6},
    air:{downwash:{strength:0},wind:{x:1,z:0},drains:{peak:.97,since:3,rain:.41,left:.83}},
    light:{rain:.41,wetness:.9},
  } as unknown as GameContext;
  readFrame(a,ctx,1);
  expect([a.block,a.at,a.landing,a.awning,a.windowId,a.windowLevel]).toEqual([1,37,1,0,9,-1]);
  expect([a.rain,a.drainPeak,a.drainSince,a.drainLeft]).toEqual([.41,.97,3,.83]);
  expect(a.people[0]).toBe(person);
  window.state='missed';
  folded.out=1.22;
  readFrame(a,ctx,2);
  expect([a.awning,a.windowId,a.windowLevel]).toEqual([-1,-1,0]);
});

test('a dark shop or a missed address cannot open a room', () => {
  const s={ ...newFrame(), flying:true, speed:10 };
  const lane=new Street(48000);
  lane.frame(s);
  for(let i=0;i<220;i++) {
    lane.tune(s,128/48000);
    lane.sample();
    expect(lane.left+lane.right).toBe(0);
  }
  s.windowId=6;
  s.windowLevel=-1;
  lane.frame(s);
  lane.tune(s,.01);
  let l=0,r=0;
  for(let i=0;i<4000;i++) {
    lane.sample();
    l+=lane.left**2;
    r+=lane.right**2;
  }
  expect(l).toBeGreaterThan(8*r);
  expect(r).toBeGreaterThan(.0001);
});

test('reset removes the last shower and every walker even during the return', () => {
  const s={ ...newFrame(), flying:true, time:3, speed:10, rain:1, landing:-1, awning:-1, windowId:6, windowLevel:1,
    people:[{id:13,x:-5.9,ahead:1,gait:-1,shoe:0 as const,glance:.7,umbrella:true}] };
  const rain=new Rain(48000), lane=new Street(48000);
  for (const unit of [rain,lane]) {
    unit.frame(s);
    let peak=0;
    for(let i=0;i<140;i++) {
      unit.tune(s,128/48000);
      for(let j=0;j<128;j++) {
        unit.sample();
        peak=Math.max(peak,Math.abs(unit.left),Math.abs(unit.right));
      }
    }
    expect(peak).toBeGreaterThan(.01);
    unit.reset(133);
    const empty=newFrame();
    unit.frame(empty);
    unit.tune(empty,.01);
    for(let i=0;i<512;i++) unit.sample();
    expect([unit.left,unit.right]).toEqual([0,0]);
  }
});
