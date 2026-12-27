import { describe, expect, it } from 'vitest';
import { Matrix4 } from 'three';
import { TransformStream } from './history';

describe('S3 instance data',()=>{
  it('leaves a stationary slot on the card, including after a sub-float rebase',()=>{
    const a=new TransformStream(2);
    const p=new Matrix4().makeTranslation(3.05,-.05,36.1);
    a.setSlot(0,p);
    a.publish();
    const before=a.version;
    a.clone();
    p.elements[14]+=1e-10;
    for(let i=0;i<120;i++) {
      a.setSlot(0,p);
      a.setPrior(0,p);
      a.publish();
    }
    expect(a.version).toBe(before);
    expect(a.previous!.version).toBeLessThan(3);
  });
  it('keeps the same parked transform in both streams when a distant slot becomes near',()=>{
    const stream=new TransformStream(2,true), m=new Matrix4();
    const prior=stream.clone();
    for(let i=0;i<12;i++) {
      m.makeTranslation(3.2,0,-120+i*7);
      stream.setSlot(0,m);
      stream.publish();
      expect(prior.version).toBe(stream.version);
      expect(prior.array[14]).toBe(stream.array[14]);
      const version=prior.version;
      stream.publish();
      expect(prior.version).toBe(version);
    }
  });
  it('keeps increasing the companion version across hidden ticks and a stop',()=>{
    const stream=new TransformStream(1), m=new Matrix4();
    const prior=stream.clone();
    let last=-1;
    for(let i=0;i<24;i++) {
      m.makeTranslation(3,0,-Math.floor(i/2));
      stream.setSlot(0,m);
      stream.publish();
      expect(prior.version).toBeGreaterThan(last);
      last=prior.version;
      // A culled batch skips this copy. On the next draw Three restores
      // the current matrix version, which may be below the GPU's version.
      if(i%3===1)prior.version=stream.version;
    }
  });
  it('puts the old pose of a moving part into its new slot, then keeps a stopped pose',()=>{
    const stream=new TransformStream(2), old=new Matrix4().makeTranslation(-2,5,-84);
    const other=new Matrix4().makeTranslation(4,1,-31), now=new Matrix4().makeTranslation(-2.1,5,-84);
    stream.setSlot(0,other);
    stream.setSlot(1,old);
    stream.publish();
    const previous=stream.clone();
    stream.setSlot(0,now);
    stream.setPrior(0,old);
    stream.publish();
    expect(previous.array[12]).toBe(-2);
    expect(stream.array[12]).toBeCloseTo(-2.1,5);
    const version=stream.version;
    stream.setSlot(0,now);
    stream.setPrior(0,now);
    stream.publish();
    expect(previous.array[12]).toBeCloseTo(-2.1,5);
    expect(stream.version).toBe(version);
  });
});
