import { expect, it } from 'vitest';
import places from './placements.json';
import { numberBays } from './plates';

it('gives nearby vehicles and immediate neighbours on each curb different numbers',()=>{
  const rows=numberBays(places);
  for(const p of places){
    if(p.body==='covered')continue;
    const row=rows.get(p)!;
    expect(row).toBeGreaterThanOrEqual(0);
    expect(row).toBeLessThan(4);
    const prior=places.filter(v=>v.block===p.block&&v.body!=='covered'&&v.at<p.at);
    const neighbour=prior.findLast(v=>Math.sign(v.x)===Math.sign(p.x));
    for(const v of prior)if(p.at-v.at<16||v===neighbour)expect(rows.get(v)).not.toBe(row);
  }
});
