// The two measurements in this audit differ on purpose. A camera looking
// through the chain may miss every link with its centre ray. Set the working
// distance to the closest part of the featured object in the lens.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DoubleSide,Matrix4,Raycaster,Triangle,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const set='hydrant40,lamp40,pipe40,yardCart40,yardGrip,yardBoxes40,yardBin40,yardHandles,yardVault40,yardFruit40,yardHinge40,yardRope40'.split(',');
const read=key=>JSON.parse(readFileSync('art/objects/'+key+'.json'));
const axis=([x,y,z])=>new Vector3(x,y,-z);
const tuple=v=>[v.x,v.y,-v.z].map(n=>Math.round(n*1e6)/1e6);
const loader=new GLTFLoader();
const up=new Vector3(0,1,0);

async function distance(shot,p,target) {
  const buf=readFileSync('art/objects/'+p.name+'.glb');
  const {scene}=await loader.parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),'');
  scene.updateMatrixWorld(true);
  const o=scene.getObjectByProperty('isMesh',true);
  const base=new Matrix4().makeRotationY(p.yaw);
  if(p.name==='cardboard')base.premultiply(new Matrix4().makeRotationZ(Math.sign(p.x)*Math.atan(.02)));
  base.setPosition(p.x,p.y,0);
  const g=o.geometry.clone().applyMatrix4(base.multiply(o.matrixWorld));
  o.geometry=g;
  o.matrixWorld.identity();
  o.material.side=DoubleSide;
  const eye=axis(shot.position),aim=axis(shot.target),forward=aim.clone().sub(eye).normalize();
  const right=forward.clone().cross(up).normalize(),top=right.clone().cross(forward);
  const pos=g.getAttribute('position'), indices=g.index.array;
  const planes=[right,top].flatMap((v,i)=>[-1,1].map(sign=>forward.clone()
    .multiplyScalar((i ? .625 : 1)*18/shot.focalLengthMm).addScaledVector(v,sign)));
  const face=new Triangle(),q=new Vector3();
  // Cut only triangles which can move the nearest point. This matters
  // for the long sides of the worktop and the rails of the folding board.
  function clipped(){
    let polygon=[face.a,face.b,face.c];
    for(const n of planes){
      if(!polygon.length)return Infinity;
      const next=[],h=eye.dot(n);
      let a=polygon.at(-1),from=n.dot(a)-h;
      for(const b of polygon){
        const to=n.dot(b)-h;
        if((from<0)!==(to<0))next.push(a.clone().lerp(b,from/(from-to)));
        if(to>=0)next.push(b);
        a=b;from=to;
      }
      polygon=next;
    }
    let min=Infinity;
    const tri=new Triangle();
    for(let j=2;j<polygon.length;j++){
      tri.set(polygon[0],polygon[j-1],polygon[j]);
      tri.closestPointToPoint(eye,q);
      min=Math.min(min,q.distanceToSquared(eye));
    }
    return min;
  }
  function measure(){
    let min=Infinity;
    for(let j=0;j<indices.length;j+=3){
      face.setFromAttributeAndIndices(pos,indices[j],indices[j+1],indices[j+2]);
      face.closestPointToPoint(eye,q).sub(eye);
      const r=q.lengthSq();
      if(!(r<min))continue;
      if(planes.some(n=>n.dot(q)<0))min=Math.min(min,clipped());
      else min=r;
    }
    return Math.sqrt(min);
  }
  const before=measure();
  assert(Number.isFinite(before),shot.name+' is outside the lens');
  for(let i=0;i<12;i++){
    const correction=measure()-target;
    if(Math.abs(correction)<.0002)break;
    eye.addScaledVector(forward,correction);
  }
  const after=measure(),centre=new Raycaster(eye,forward).intersectObject(o,false)[0]?.distance;
  g.dispose();
  return {name:shot.name,subject:p.name,before,after,centre,position:tuple(eye)};
}
export async function closeViews(views,placements,log=false) {
  const measured=[];
  for(const name of [...set,'yardMailMetre']){
    const target=name==='yardMailMetre'?1:.4;
    const shot=views.find(s=>s.name===name);
    const p=placements.find(q=>q.block===shot.block&&q.at===shot.at);
    const ref=await distance(shot,p,target);
    if(log)console.log(name,ref.before.toFixed(4),ref.after.toFixed(4),ref.centre?.toFixed(4),ref.position);
    assert(Math.abs(ref.after-target)<.001,'Adjust the camera for '+name);
    if(target===1){shot.position=ref.position;continue;}
    measured.push({...shot,name:'close'+p.name[0].toUpperCase()+p.name.slice(1),position:ref.position});
  }
  return measured;
}
if(process.argv[1]?.replaceAll('\\','/').endsWith('/focus.mjs'))await closeViews(read('shots'),read('placements'),true);
