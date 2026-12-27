import { Matrix4 } from 'three';

type Bay={x:number;y:number;at:number;block:string;body:string;yaw:number;roll:number};
const curvature=-.18/(4.2*4.2);
const maxYaw=Math.PI/120;

// The physical bay and its occluder stay on the survey. Vary the picture
// from a private seed in millimetres, independent of chunk or replay order.
export function parkingPose(p:Bay) {
  const side=Math.sign(p.x), van=p.body==='panelVan'||p.body==='delivery';
  let seed=Math.imul(Math.round(1000*p.at)*side,0x9e3779b1)^(p.block==='canalGrand'?9901:223);
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // At a bumper, delta yaw costs lateral room. Keep the lane edge clear
  // even at the long door of the delivery van, and allow for the old inset.
  const yaw=Math.max(-maxYaw,Math.min(maxYaw,p.yaw+(random()-.5)*.033));
  const reach=p.body==='delivery'?3.49:van?2.73:p.body==='saloon'?2.45:2.21;
  const guard=.022+reach*Math.abs(yaw-p.yaw);
  const limit=van?.147-2.72*Math.abs(Math.sin(yaw)):.14;
  const shift=guard+(Math.min(.14,limit)-guard)*random();
  const x=p.x+side*shift, y=p.y+curvature*.5*(x*x-p.x*p.x);
  // Roll across the street after yaw so front and rear tyres sit on
  // the same tangent. The van mesh already includes the old right camber.
  const baked=p.roll-Math.atan(curvature*p.x);
  const matrix=new Matrix4().makeRotationZ(Math.atan(curvature*x))
    .multiply(new Matrix4().makeRotationY(yaw)).multiply(new Matrix4().makeRotationZ(baked))
    .setPosition(x,y,-p.at);
  const angle=5+9*random();
  const steer=!van&&p.body!=='covered'&&shift>.081&&random()<.57?-side*angle*Math.PI/180:0;
  return {matrix,x,y,yaw,steer,shift};
}
