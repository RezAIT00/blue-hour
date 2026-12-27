// Isolate the sound of a walking pass at the same pace in three shoes,
// then a bystander and four people whose order of proximity changes.
import assert from 'node:assert/strict';
import { Pavement } from '../../src/audio/pavement.mjs';
import { newFrame } from '../../src/audio/frame.ts';
import { sr, write } from './render.mjs';
const path='out/S1/G2/pavement', fps=60, size=sr/fps;
const length=4*sr, people=new Pavement(sr);
function take(shoe, turn, high, weather, crowd, reverse=false) {
  const samples=[new Float32Array(length),new Float32Array(length)];
  const s={...newFrame(),speed:9.6,altitude:high,wet:1,rain:weather,flying:true};
  people.reset(2);
  const heels=[], looks=[];
  let count=0;
  for(let i=0;i<4*fps;i++) {
    s.time=i/fps;
    s.people=Array.from({length:crowd},(_,index)=>{
      const t=s.time-.25*index;
      return {id:40+index, x:index%2 ? 5.85 : -5.85, ahead:(2-t)*9,
        gait:shoe<0 ? -1 : (t+1)%1, shoe:Math.max(0,shoe), umbrella:weather>0,
        glance:turn ? Math.min(1.07,Math.max(0,(t-1.39)*2)) : 0};
    });
    if(reverse && i>0 && i%2) s.people.reverse();
    people.frame(s);
    count=Math.max(count,people.active);
    for(const w of people.walkers) {
      if(w.stepAge===0 && w.force) heels.push(i);
      if(w.gasp===.0001) looks.push(i);
    }
    for(let at=i*size;at<(i+1)*size;at+=128) {
      const n=Math.min(128,(i+1)*size-at);
      people.tune(n/sr);
      for(let j=at;j<at+n;j++){
        people.sample(); samples[0][j]=people.left; samples[1][j]=people.right;
      }
    }
  }
  const db=samples.map(x=>10*Math.log10(x.reduce((u,v)=>u+v*v,0)/length));
  if(crowd===1) {
    assert.deepEqual(heels,shoe>=0 ? [30,60,90,120,150,180,210] : []);
    assert(db[0]>db[1]+6);
    assert.equal(looks.length,turn && high<3.8 ? 1 : 0);
  }
  assert(count<=4);
  console.log(shoe,weather,count,db.map(x=>x.toFixed(2)),looks);
  return samples;
}
const takes=[0,1,2].map(shoe=>take(shoe,false,.8,0,1));
takes.push(take(-1,true,.8,0,1),take(-1,true,.8,1,1),take(2,true,.8,.6,4));
assert.deepEqual(takes.at(-1),take(2,true,.8,.6,4,true));
take(1,true,6,0,1);
take(1,true,1,1,5);
const full=[0,1].map(c=>{
  const out=new Float32Array(takes.length*length);
  for(let i=0;i<takes.length;i++) for(let j=0;j<length;j++)
    out[i*length+j]=takes[i][c][j]*Math.min(1,j/1440,(length-j-1)/1440);
  return out;
});
write(path+'.wav',full);
