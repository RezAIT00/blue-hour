// node --experimental-strip-types art/machines/parkFit.mjs
// Read back the same compressed vertices as the game and test the placement in road coordinates.
import fs from 'node:fs';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { gap, newPlaced, placeShape, touch as closestPoint } from '../../src/game/shapes.ts';
import { profile, STREET } from '../../src/world/street/survey.ts';
import { parkingPose } from '../../src/world/machines/parking.ts';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({'meshopt.decoder':MeshoptDecoder});
function read(file) {
  if(process.argv.includes('--stage'))return JSON.parse(fs.readFileSync('out/S3/'+file+'.json'));
  const raw=fs.readFileSync('art/machines/'+file+'.json','utf8');
  if(raw!==fs.readFileSync('src/world/machines/'+file+'.json','utf8'))throw Error('Resync '+file);
  return JSON.parse(raw);
}
const solids=read('solids'), placements=read('placements');
const v=a=>new Vector3().fromArray(a);
const seen=new Set(), colours=new Set();
let error=0, clearance=10, touch=0, separation=10;
let intrusion=-Infinity, sideways=-Infinity, roadward=-Infinity, kerb=10, roof=0, heave=0, turned=0, visualContact=0, tested=0, ends=0;
const drawn=new Vector3(),armValue=[];
for (const item of placements) {
  const {x,y,at,yaw,name,roll=0,body=name,enamel=0,block}=item;
  if(colours.has(body+enamel))throw Error('Repeated paint '+body+enamel);
  colours.add(body+enamel);
  const depth=o=>({covered:2.195,compact:1.998,estate:1.998,saloon:2.42,panelVan:2.722,delivery:3.48})[o.body??o.name]+Math.abs(o.yaw);
  const hydrant=block==='canalGrand'?x>0?14:100.3:x>0?102:12;
  if(Math.abs(at-hydrant)-depth(item)<4.6)throw Error('Hydrant blocked '+at);
  for(const peer of placements)if(peer!==item&&peer.block===block&&peer.x===x)
    separation=Math.min(separation,Math.abs(at-peer.at)-depth(peer)-depth(item));
  const doc=await io.read('public/machines/'+(body==='delivery'?'panelVan':body)+'.glb');
  const local=new Matrix4().makeRotationY(yaw).setPosition(x,y,-at);
  const shapes=solids[name].map(s=>{
    const shape={...s,a:v(s.a),b:v(s.b),turn:s.turn?new Quaternion().fromArray(s.turn):undefined}, out=newPlaced();
    placeShape(shape,local,0,0,0,out);
    return out;
  });
  const feet=[1,1,1,1], stance=[1,1,1,1], P=new Vector3(), V=new Vector3(), vec=[];
  const pose=parkingPose(item),side=Math.sign(x),s=pose.steer;
  const dc=Math.cos(pose.yaw+s)-Math.cos(pose.yaw), ds=Math.sin(pose.yaw+s)-Math.sin(pose.yaw);
  const lane=Math.min(...shapes.map(b=>b.kind===0?
    b.x*side-Math.abs(b.axes[0])*b.hx-Math.abs(b.axes[3])*b.hy-Math.abs(b.axes[6])*b.hz-b.radius:
    Math.min(b.x*side,(b.kind===1?b.ex:b.x)*side)-b.radius));
  if(s)turned++;
  let closest=Infinity, near=0, far=0, max=0;
  for(const node of doc.getRoot().listNodes()) {
    if(!node.getMesh()||node.getName().startsWith('crossing_')) continue;
    const prim=node.getMesh().listPrimitives()[0];
    if((body==='delivery')!==node.getName().startsWith('delivery'))continue;
    const coarse=/^(coarse|deliveryFar)_/.test(node.getName());
    if(coarse) far+=prim.getIndices().getCount()/3;
    else near+=prim.getIndices().getCount()/3;
    const m=new Matrix4().fromArray(node.getWorldMatrix());
    const render=m.clone().premultiply(pose.matrix),arm=prim.getAttribute('_ARM');
    const carriesWheels=/^(compact|saloon|estate)$/.test(body)&&/_(rubber|aluminium)$/.test(node.getName());
    if(carriesWheels!==!!arm)throw Error('Steering arm missing or on the wrong part '+node.getName());
    let wheelMask=0;
    m.premultiply(new Matrix4().makeRotationZ(roll));
    const position=prim.getAttribute('POSITION');
    let worst=0,where=new Vector3();
    for (let i=0;i<position.getCount();i++) {
      V.fromArray(position.getElement(i,vec)).applyMatrix4(m);
      P.copy(V).applyMatrix4(local);
      closest=Math.min(closest,Math.abs(P.x));
      // Apply the steering lever just as the vertex stage does, after
      // instancing. Measure the road-facing limit, not the pavement side.
      drawn.fromArray(vec).applyMatrix4(render);
      if(arm){
        const [a,b]=arm.getElement(i,armValue), dx=a*dc+b*ds;
        if(a||b){
          if(V.z>=-.948||Math.abs(a)>.117||Math.abs(b)>.311)throw Error('Vertex outside front wheels '+[node.getName(),a,b,V.z].join(' '));
          wheelMask|=V.x>0?1:2;
        }
        drawn.x+=dx;drawn.y+=Math.sign(s)*.032*dx;drawn.z+=b*dc-a*ds;
      }
      tested++;
      intrusion=Math.max(intrusion,lane-side*drawn.x);
      sideways=Math.max(sideways,side*(P.x-drawn.x));
      if(Math.abs(V.z)>1.77)ends=Math.max(ends,Math.abs(P.z-drawn.z));
      if(V.y>1.22){
        roof=Math.max(roof,Math.abs(P.x-drawn.x));
        heave=Math.max(heave,Math.abs(P.y-drawn.y));
      }
      if(V.y<.165)kerb=Math.min(kerb,STREET.kerb-side*drawn.x);
      if(!coarse && (node.getName().endsWith('rubber')||node.getName()==='covered_canvas') && V.y<.09) {
        const j=(V.x>0?1:0)+(V.z>0?2:0);
        feet[j]=Math.min(feet[j],P.y-profile(P.x));
        stance[j]=Math.min(stance[j],drawn.y-profile(drawn.x));
      }
      let d=Infinity, support=P.x;
      for(const shape of shapes) {
        const candidate=gap(P.x,P.y,P.z,P.x,P.y,P.z,0,shape);
        if(candidate<d){
          d=candidate;
          support=closestPoint.px;
        }
        if(d<=0) break;
      }
      // How far each vertex projects towards the lane from its own
      // closest solid, including where the body tapers at the ends.
      roadward=Math.max(roadward,side*((d>0?support:P.x)-drawn.x));
      if(coarse)continue;
      if(d>worst) {
        worst=d;
        where.copy(V);
      }
      max=Math.max(max,d);
    }
    if(arm&&wheelMask!==3)throw Error('Front axle incomplete '+node.getName());
    if(!seen.has(name)&&!coarse)console.log(node.getName(),worst.toFixed(4),'at',where.toArray().map(n=>n.toFixed(4)).join(' '));
  }
  if(!seen.has(name)) console.log(name,near,'near',far,'far',closest.toFixed(4),'m clearance',feet.map(f=>Math.round(f*1e4)/10),'mm tyre height',max.toFixed(4),'m outward');
  seen.add(name);
  error=Math.max(max,error);
  clearance=Math.min(closest,clearance);
  touch=Math.max(touch,...feet.map(Math.abs));
  visualContact=Math.max(visualContact,...stance.map(Math.abs));
  if(max>.04 || near>60000 || far>4000 || closest<1.6 || feet.some(f=>Math.abs(f)>.01)) process.exitCode=1;
}
console.log({vehicles:placements.length,error,clearance,touch,separation});
if(separation<.24) throw Error('Bumper clearance below .24 m');
console.log({tested,turned,intrusion,sideways,roadward,kerb,roof,heave,visualContact,ends});
if(intrusion>.02||sideways>0||roadward>.02||kerb<=0||heave>.01||visualContact>.01||ends>.02)throw Error('Parked envelope or tyre contact');
