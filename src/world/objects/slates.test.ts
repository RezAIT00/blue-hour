import {BufferGeometry, Float32BufferAttribute} from 'three';
import {expect, it} from 'vitest';
import {boardAt, lettered, slates} from './slates';
import places from './placements.json';

it('separates like boards by 60 m even across the crossings and the return',()=>{
  const last=new Map<string,number>();
  let distance=0;
  for(let lap=0;lap<2;lap++){
    for(const block of ['canalGrand','broomeSpring'] as const){
      const rows=places.filter(p=>p.name==='board'&&p.block===block).sort((a,b)=>a.at-b.at);
      // The renderer keeps one surface per side of each five metre bin.
      const bins=new Set(rows.map(p=>Math.floor(p.at/5)+':'+Math.sign(p.x)));
      expect(bins.size).toBe(rows.length);
      for(const p of rows){
        const face=boardAt(block,p.at),at=distance+p.at;
        expect(at-(last.get(face)??-Infinity)).toBeGreaterThanOrEqual(60);
        last.set(face,at);
      }
      distance+=block==='canalGrand'?143.4+15.1:145.8+15.2;
    }
  }
  expect(new Set(last.keys())).toEqual(new Set(slates));
  expect(boardAt('canalGrand',14.978)).toBe('flowers');
  expect(boardAt('canalGrand',12.621)).toBe('coffee');
});

it('changes only print and oak coordinates on the shared A-frame',()=>{
  const original=new BufferGeometry().setIndex([0,1,2,0,2,3]);
  const pixels=[1549,1549,2035,2035,1075,1600,400,700];
  const uv=new Float32BufferAttribute(pixels.map(v=>v/2048),2);
  original.setAttribute('uv',uv);
  original.setAttribute('position',new Float32BufferAttribute([0,0,0,1,0,0,1,1,0,0,1,0],3));
  original.computeBoundingBox();
  original.computeBoundingSphere();
  for(const [slot,face] of slates.entries()){
    const variant=lettered(original,face),print=variant.getAttribute('uv');
    expect(variant.getAttribute('position')).toBe(original.getAttribute('position'));
    expect(variant.index).toBe(original.index);
    expect(variant.boundingBox).toBe(original.boundingBox);
    expect(variant.boundingSphere).toBe(original.boundingSphere);
    expect(print.getX(0)*2048).toBeCloseTo(1542.5+256*(slot%2),1);
    expect(print.getY(1)*2048).toBeCloseTo(1785.5+256*(slot>>1),1);
    expect(print.getY(2)*2048).toBeGreaterThan(1575);
    expect(print.getY(2)*2048).toBeLessThan(1656);
    expect(print.getX(3)*2048).toBeCloseTo(400,1);
    expect(print.getY(3)*2048).toBeCloseTo(700,1);
  }
  expect(original.getAttribute('uv')).toBe(uv);
  expect(Array.from(uv.array,v=>v*2048)).toEqual(pixels);
});
