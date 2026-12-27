import { BufferGeometry, Float32BufferAttribute, InstancedMesh, Matrix4, Sphere, type Vector3 } from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { TransformStream } from './history';

// In metres. Wheel centres must agree with park.mjs and the three blocker bodies.
const chassis:Record<string,number[]> = {
  covered:[.716,-1.28,1.293,.902,2.183],
  van:[.816,-1.675,1.698,.998,2.675],
  delivery:[.816,-1.675,1.698,.998,2.675],
  saloon:[.749,-1.421,1.374,.914,2.366],
  compact:[.732,-1.267,1.289,.896,1.972],
  estate:[.732,-1.267,1.289,.896,1.972],
};

// Multiply the light already on the road by the unoccluded fraction. The broad
// sky term lives in O2's lighting kit. Only the tight penumbra is drawn here.
export function makeContact() {
  const xyz:number[]=[], rgba:number[]=[], index:number[]=[];
  const rings=[[0,.957],[.58,.928],[.746,.786],[.865,.331],[.944,.064],[1,0]];
  const count=16;
  for (let j=0;j<rings.length;j++) {
    const [r,opacity]=rings[j];
    for (let i=0;i<count;i++) {
      const angle=i*2*Math.PI/count;
      const edge=(a:number)=>Math.sign(a)*Math.abs(a)**.415*r;
      xyz.push(edge(Math.cos(angle)),0,edge(Math.sin(angle)));
      rgba.push(0,0,0,opacity);
      const a=j*count+i,b=j*count+(i+1)%count;
      if(j)index.push(a-count,b,a,b-count,b,a-count);
    }
  }
  const geo=new BufferGeometry().setIndex(index);
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new Float32BufferAttribute(rgba,4));
  geo.computeVertexNormals();
  const unlit=new MeshBasicNodeMaterial();
  unlit.vertexColors=true;
  unlit.transparent=true;
  unlit.fog=false;
  unlit.toneMapped=false;
  unlit.depthWrite=false;
  const mesh=new InstancedMesh(geo,unlit,384);
  mesh.instanceMatrix=new TransformStream(384,true);
  mesh.boundingSphere=new Sphere();
  mesh.frustumCulled=false;
  mesh.renderOrder=-2;
  mesh.name='machines.contact';
  mesh.userData.stationary=true;
  mesh.count=0;
  mesh.visible=false;
  return mesh;
}

// The crossing falls away from its centre towards both gutters. A tangent
// four millimetres above the centre line clears the joint in the asphalt.
export function crossingFootprints() {
  const [track,a,b,width,length]=chassis.saloon;
  const patch=(x:number,z:number,w:number,l:number)=>new Matrix4().makeScale(w,1,l).setPosition(x,.004,z);
  const patches=[patch(0,0,width+.266,length+.217)];
  for(const s of [-1,1])for(const z of [a,b])patches.push(patch(s*track,z,.235,.369));
  return patches;
}

export function footprints(body:string, entry:Matrix4, x:number, z:number, yaw:number, origin:Vector3, steer=0) {
  const [track,a,b,width,length]=chassis[body], result: Matrix4[]=[];
  const c=Math.cos(yaw), s=Math.sin(yaw);
  // Each of the four shadows is tangent to the surveyed camber at its own
  // centre. The road is tessellated every .35 m, well inside the 1.4 mm bias.
  function patch(dx:number,dz:number,w:number,l:number) {
    const px=x+c*dx+s*dz, pz=z+c*dz-s*dx, slope=-.18*px/(4.2*4.2);
    const angle=dz===a?yaw+steer:yaw,rc=Math.cos(angle),rs=Math.sin(angle);
    const m=new Matrix4().set(rc*w,0,rs*l,px, slope*rc*w,1,slope*rs*l,slope*px*.5+.0014, -rs*w,0,rc*l,pz, 0,0,0,1);
    m.premultiply(entry);
    m.elements[12]-=origin.x;
    m.elements[13]-=origin.y;
    m.elements[14]-=origin.z;
    result.push(m);
  }
  patch(0,0,width+.205,length+.326);
  for(const side of [-1,1]) for(const axle of [a,b])patch(side*track,axle,body==='van'||body==='delivery'?.249:.208,.368);
  return result;
}
