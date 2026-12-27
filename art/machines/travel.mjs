// Verify the cylinder overlap, real pivot centres and collision envelope through one cycle.
// node --experimental-strip-types art/machines/travel.mjs
import { Matrix4, Vector3 } from 'three';
import { models } from '../../src/world/machines/motion.ts';

const model=models.find(m=>m.kind==='tailLift');
const matrices=model.parts.map(()=>new Matrix4());
const spec={size:1,y:1.5,phase:0,period:1,travel:0};
const closed={low:0,high:0};
let gap=0,overlap=1,low=10,high=-10,front=0,speed=0,previous=0;
const first=new Vector3(),second=new Vector3();
let lastLength=0,lastHeight=0,clearance=Infinity;
for(let i=0;i<=1248;i++){
  const t=i/120;
  model.pose(spec,t,matrices);
  const [,deck,links,housing,rod]=matrices;
  first.set(1.092,0,Math.hypot(1.28,.475)).applyMatrix4(links);
  second.set(1.092,-.46,1.096).applyMatrix4(deck);
  gap=Math.max(gap,first.distanceTo(second));
  first.set(.919,0,0).applyMatrix4(rod);
  second.set(.919,-.52,.9).applyMatrix4(deck);
  gap=Math.max(gap,first.distanceTo(second));
  second.set(.919,0,0).applyMatrix4(housing);
  const distance=first.distanceTo(second),height=deck.elements[13];
  overlap=Math.min(overlap,.698+.65-distance);
  if(i&&(distance-lastLength)*(height-lastHeight)>1e-12) throw Error('Reversal inside stroke');
  lastLength=distance;
  lastHeight=height;
  // Check the top of the ram collar and both moving knuckles against
  // the inner tread and full-width toe. The ends of the pins engage by design.
  for(const [matrix,x,z,r] of [[links,1.092,Math.hypot(1.28,.475),.061],[housing,.919,.69,.064],[rod,.919,0,.052]]){
    const pt=first.set(x,0,z).applyMatrix4(matrix);
    clearance=Math.min(clearance,pt.x-r-.838,1.182+deck.elements[14]-pt.z-r);
  }
  model.closed(spec,t,closed);
  if(i===0){low=closed.low;high=closed.high;}
  if(Math.abs(closed.low-low)+Math.abs(closed.high-high)>1e-6)throw Error('Passage changed at '+t);
  front=Math.max(front,deck.elements[14]);
  speed=Math.max(speed,Math.abs(deck.elements[13]-previous)*120*(i?1:0));
  previous=deck.elements[13];
}
console.log({gap,overlap,low,high,front,speed,clearance});
if(gap>1e-5||overlap<.01||clearance<.01)throw Error('Linkage disconnects');
