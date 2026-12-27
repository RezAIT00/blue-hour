import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import type { GameContext, StreetPiece } from '../../contracts';
import { Traffic, crossingX } from './crossing';
import { crossingFootprints } from './contact';

describe('the car across Greene',()=>{
  for(const seed of [1,2]) {
    const sign=seed&1?1:-1;
    it('matches the sound marks and stays clear in direction '+sign,()=>{
      expect(crossingX(seed,46.0625)).toBe(-9*sign);
      expect(crossingX(seed,32)).toBeCloseTo(0);
      expect(crossingX(seed,17.9375)).toBe(9*sign);
      let closest=Infinity;
      for(let i=-2600;i<9000;i++){
        const ahead=i/100;
        const dx=Math.max(0,Math.abs(crossingX(seed,ahead))-2.5);
        const dz=Math.max(0,Math.abs(ahead)-1.028);
        closest=Math.min(closest,Math.hypot(dx,dz));
      }
      expect(closest).toBeGreaterThan(14.5);
    });
    it('stays on the pavement over a rebase and clears the old velocity after a cut '+sign,()=>{
      const p={id:36,seed,crossing:'grand',startDistance:305,length:20,entry:new Matrix4().makeTranslation(0,.4,-305)} as StreetPiece;
      const interpolated={distance:283},originOffset=new Vector3();
      const ctx={light:{},interpolated,originOffset,street:{ground:()=>false,roadHeight:()=>.4}} as unknown as GameContext;
      const car=new Traffic(ctx);
      expect(car.pose(ctx,[p])).toBe(true);
      expect(new Vector3(0,0,-1).transformDirection(car.current).x).toBeCloseTo(sign);
      const patches=crossingFootprints();
      expect(patches).toHaveLength(5);
      const tyre=new Vector3().setFromMatrixPosition(patches[1]!).applyMatrix4(car.current);
      expect(tyre.x).toBeCloseTo(1.421*sign);
      expect(tyre.y).toBeCloseTo(.404,4);
      const old=car.current.clone();
      interpolated.distance+=.2;
      originOffset.z+=256;
      p.entry.elements[14]+=256;
      car.pose(ctx,[p]);
      expect(car.prior).toEqual(old);
      expect(car.current.elements[12]).toBeCloseTo(sign*.128);
      expect(car.current.elements[14]).toBe(-315);
      const after=new Vector3().setFromMatrixPosition(patches[1]!).applyMatrix4(car.current);
      expect(after.x-tyre.x).toBeCloseTo(sign*.128,4);
      expect(after.z).toBeCloseTo(tyre.z,4);
      expect(car.current.elements[13]).toBe(.4);
      interpolated.distance=40;
      expect(car.pose(ctx,[p])).toBe(false);
      expect(car.fixture.visible).toBe(false);
      interpolated.distance=315;
      car.pose(ctx,[p]);
      expect(car.current).toEqual(car.prior);
      expect(car.current.elements[12]).toBeCloseTo(20.48*sign);
      car.dispose();
    });
  }
});
