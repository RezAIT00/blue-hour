import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { footprints } from './contact';
import { parkingPose } from './parking';
import places from './placements.json';

it('parks from fixed bay coordinates without changing the survey or repeating the adjacent body',()=>{
  const byBay=places.map(p=>parkingPose(Object.freeze({...p})));
  for(const [i,p] of places.entries()){
    const pose=byBay[i],side=Math.sign(p.x);
    expect(Math.abs(pose.yaw)).toBeLessThanOrEqual(Math.PI/120);
    expect(side*(pose.x-p.x)).toBeGreaterThanOrEqual(0);
    expect(side*(pose.x-p.x)).toBeLessThanOrEqual(.14);
    expect(pose.matrix.elements[14]).toBe(-p.at);
    if(pose.steer){
      expect(-side*pose.steer).toBeGreaterThanOrEqual(5*Math.PI/180);
      expect(-side*pose.steer).toBeLessThanOrEqual(20*Math.PI/180);
    }
    const row=places.filter(o=>Math.sign(o.x)===side);
    expect(row[(row.indexOf(p)+1)%row.length].body).not.toBe(p.body);
  }
  expect([...places].reverse().map(parkingPose).reverse()).toEqual(byBay);
  expect(new Set(byBay.map(p=>p.shift)).size).toBe(places.length);
});

it('turns the contact at each front tyre while leaving the rear pair square to the body',()=>{
  const origin=new Vector3(0,0,80),entry=new Matrix4().makeTranslation(0,0,-140);
  let angled=0;
  for(const p of places){
    const {x,yaw,steer}=parkingPose(p);
    if(!steer)continue;
    angled++;
    const shadows=footprints(p.body,entry,x,-p.at,yaw,origin,steer);
    for(const [i,m] of shadows.entries()){
      const heading=Math.atan2(m.elements[8],m.elements[10]);
      expect(heading).toBeCloseTo(yaw+(i===1||i===3?steer:0),8);
    }
    expect(shadows[0].elements[12]).toBeCloseTo(x);
    expect(shadows[0].elements[14]).toBeCloseTo(-220-p.at);
  }
  expect(angled).toBeGreaterThan(0);
});
