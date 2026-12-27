import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { HazardSpec } from '../../contracts';
import { hanging } from './hanging';
import places from './placements.json';
import solids from './solids.json';

describe('street fixtures', () => {
  for (const model of hanging) {
    it(model.kind + ' is periodic and encloses the tilted parts across the lane', () => {
      const sign = model.kind === 'hangingSign';
      expect(model.effect).toBe(sign ? 'solid' : 'graze');
      const pose = model.parts.map(() => new Matrix4());
      const again = model.parts.map(() => new Matrix4());
      const out = { low:0,high:0 };
      for (const side of ['left','right'] as const) for (const size of [.9,1,1.1]) {
        const h: HazardSpec = { kind:model.kind,id:1,seed:57,x:0,y:4,at:55,side,size,travel:sign ? .25 : .3,period:2.3,phase:.17,
          anchor:{ name:'wall',side,at:55,x:side==='left' ? -7.52 : 7.52,y:6.1,for:[model.kind] } };
        for (let tick = 0; tick < 20; tick++) {
          const t = .117*tick;
          model.pose(h,t,pose);
          model.pose(h,t-h.period,again);
          model.closed(h,t,out);
          for (let i = 0; i < pose.length; i++) {
            expect(pose[i].determinant()).toBeGreaterThan(0);
            expect(Math.max(...pose[i].elements.map((e,j)=>Math.abs(e-again[i].elements[j])))).toBeLessThan(1e-10);
          }
          const heights: number[] = [];
          for (const shape of model.shapes) {
            if (shape.part > 1) continue;
            for (let j=0;j<8;j++) {
              const p = new Vector3(j&1 ? 1:-1,j&2 ? 1:-1,j&4 ? 1:-1).multiply(shape.b).add(shape.a);
              heights.push(p.applyMatrix4(pose[shape.part]).y);
            }
          }
          expect(out.low).toBeCloseTo(Math.min(...heights),8);
          expect(out.high).toBeCloseTo(Math.max(...heights),8);
          const pin = new Vector3(0,sign ? .884 : 0,0).applyMatrix4(pose[0]);
          if (sign) expect(pin.distanceTo(new Vector3(0,h.y+.884*size,0))).toBeLessThan(1e-8);
          else expect(pin.distanceTo(new Vector3().applyMatrix4(pose[2]))).toBeLessThan(1e-8);
        }
      }
    });
  }
  it('turns each diffuser in towards the kerb, at the same height as the bake', () => {
    for (const p of places) {
      const x=Math.abs(p.x);
      if (p.mounted) {
        expect(['handles','sill','doormat']).toContain(p.name);
        expect(p.y).toBeGreaterThanOrEqual(.12);
        expect(x).toBeGreaterThan(7);
      } else if (['grand','spring'].includes(p.block)) {
        expect(p.y).toBeGreaterThanOrEqual(.06);
        expect(p.y).toBeLessThanOrEqual(.1284);
      } else {
        const floor = p.name==='hawser'?.1284+.90:x<4.2?-.09*(x/4.2)**2:.06+.02*(x-4.2);
        expect(p.y).toBeCloseTo(floor,5);
      }
      if (p.name !== 'crook') continue;
      const lamp = p.lamp!;
      const centre = new Vector3().fromArray(lamp.offset).applyAxisAngle(new Vector3(0,1,0),p.yaw);
      expect(centre.y).toBeCloseTo(6.604,4);
      expect(centre.x * Math.sign(p.x)).toBeCloseTo(-.7366,4);
      expect(Math.abs(p.x + centre.x)-.196).toBeGreaterThan(3);
      expect(lamp.nits).toBeGreaterThan(0);
      expect(lamp.candela).toBeGreaterThan(0);
    }
  });
  it('keeps the loading platform visible inside the coil and light between the legs of the board', () => {
    // The light baker casts the box shapes onto the pavement.
    const ring = solids.hawser.filter(shape=>shape.kind==='box');
    expect(ring).toHaveLength(4);
    for(const {a,b} of ring) expect(Math.max(Math.abs(a[0])-b[0],Math.abs(a[2])-b[2])).toBeGreaterThan(.1);
    const boards=solids.board.filter(shape=>shape.kind==='box');
    expect(boards).toHaveLength(2);
    for(const {a,b,turn} of boards) {
      expect(a[1]-Math.hypot(b[1],b[2])).toBeGreaterThan(.2);
      expect(Math.hypot(...turn!)).toBeCloseTo(1,6);
    }
  });
  it('leaves the flight corridor clear and gives each fixture a collision shape', () => {
    for (const p of places) {
      const shapes = solids[p.name as keyof typeof solids];
      expect(shapes?.length).toBeGreaterThan(0);
      for (const shape of shapes) {
        const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
        const away=(v:number[])=>Math.abs(p.x+c*v[0]+s*v[2]);
        if(shape.kind==='box') {
          const extent=Math.abs(c)*shape.b[0]+Math.abs(s)*shape.b[2];
          expect(away(shape.a)-extent,p.name).toBeGreaterThan(3);
        } else expect(Math.min(away(shape.a),away(shape.b))-shape.radius,p.name).toBeGreaterThan(3);
      }
    }
  });
});
