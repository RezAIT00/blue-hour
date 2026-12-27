// Independent dry tap on the far street with the listener at head height.
import assert from 'node:assert/strict';
import { Street } from '../../src/audio/street.mjs';
import { newFrame } from '../../src/audio/frame.ts';
import { sr, write } from './render.mjs';
const len=4*sr, size=sr/60;
const unit=new Street(sr), out=[new Float32Array(6*len),new Float32Array(6*len)];
const rms=(x,start,end)=>Math.sqrt(x.subarray(start*sr,end*sr).reduce((a,v)=>a+v*v,0)/((end-start)*sr));
function take(index,id) {
  unit.reset(187);
  if(index===2) unit.wait=0;
  const s={...newFrame(),flying:true, wet:1, altitude:1.15,speed:10};
  const frames=[new Float32Array(len),new Float32Array(len)];
  for(let i=0;i<240;i++) {
    const t=s.time=i/60, near=Math.max(0,1-((t-2)/1.26)**2)**2;
    if(index===0) s.crossing=t*10-52;
    if(index===1 && !i) { s.crossing=24; unit.car.wait=.32; }
    if(index===2) s.shopL=near;
    if(id!==undefined) {
      s.windowId=id; s.windowLevel=near;
      if(i===120) unit.event({type:'delivered',data:{delivery:id}});
    }
    unit.frame(s);
    for(let at=i*size;at<(i+1)*size;at+=128) {
      const n=Math.min(128,(i+1)*size-at);
      unit.tune(s,n/sr);
      for(let j=at;j<at+n;j++) {
        unit.sample(); frames[0][j]=unit.left; frames[1][j]=unit.right;
      }
    }
  }
  const levels=frames.map(x=>rms(x,0,4));
  console.log(index,id,unit.kind,levels.map(v=>20*Math.log10(v)));
  if(index<0) {assert.deepEqual(levels,[0,0]);return;}
  if(index===0) {
    const balance=(a,b)=>rms(frames[0],a,b)-rms(frames[1],a,b);
    assert(balance(1.13,1.73)*balance(2.3,2.9)<0);
  } else if(index===2) assert(levels[0]>3*levels[1]);
  else if(index>2) {
    assert(levels[1]>3*levels[0]);
    assert.equal(unit.kind,index-3);
    assert(rms(frames[1],3.7,4)<.0001);
  }
  assert(Math.max(...levels)>.001);
  for(let j=0;j<2;j++) out[j].set(frames[j],index*len);
}
take(-1);
take(0);
take(1);
take(2);
take(3,0);
take(4,6);
take(5,1);
write('out/S1/G2/rooms.wav',out);
