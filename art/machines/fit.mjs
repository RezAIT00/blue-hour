// node --experimental-strip-types art/machines/fit.mjs
// Measure the outward distance of decoded render vertices to O5's union of placed shapes, in metres.
// Size one, both LODs and the mirror proxy. This is a one-way vertex test, not a test of interior gaps.
// Jibs, mast fixings, scaffolding feet and gondola supports outside the flight lane are scenery.
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { Matrix4, Vector3 } from 'three';
import { models } from '../../src/world/machines/motion.ts';
import { gap, newPlaced, placeShape } from '../../src/game/shapes.ts';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({'meshopt.decoder':MeshoptDecoder});
const data = await Promise.all(['works','cargo','freight'].map(f=>io.read('public/machines/'+f+'.glb')));
const meshes = data.flatMap(doc=>doc.getRoot().listNodes().filter(n=>n.getMesh()));
const P=new Vector3(), rot=new Matrix4(), world=new Matrix4();
const stepCount=36;
const details={sleeve:'ledger',beacon:'head',cargo:'load',coarse:'load',prop:'airframe',carrier:'airframe',truck:'chassis',basket:'stage',platform:'deck',arms:'links',pump:'barrel',piston:'rod'};
let worst=0, tests=0;
for(const model of models) {
  const period=model.kind==='tailLift'?10.4:2*Math.PI*Math.sqrt(11.861/9.81);
  const spec = { kind:model.kind, at:0, x:0, y:4.739, size:1, phase:0, travel:.77, id:0, side:'right',
    seed:1, period, anchor:{ y:model.kind==='trafficLight'?8.2:16.6 } };
  const pose=model.parts.map(()=>new Matrix4());
  const shapes=model.shapes.map(()=>newPlaced());
  const pieces=[];
  for(const node of meshes) {
    const name=node.getName(), id=name.split('_')[0];
    const rotor=id==='prop';
    const lead=model.kind==='trafficLight'&&id==='rope';
    const part=model.parts.indexOf(lead?'lead':details[id]??id);
    if(part<0) continue;
    if(id==='coarse') {
      const full=meshes.find(m=>m.getName()===name.replace('coarse_','cargo_'));
      if(!full||String(node.getWorldMatrix())!==String(full.getWorldMatrix())) throw Error(name+' mirror frame mismatch');
    }
    const m=new Matrix4().fromArray(node.getWorldMatrix());
    const pos=node.getMesh().listPrimitives()[0].getAttribute('POSITION');
    const vec=[],points=[];
    for(let i=0;i<pos.getCount();i++) points.push(new Vector3().fromArray(pos.getElement(i,vec)).applyMatrix4(m));
    pieces.push({name:lead?'lead_steel':name,rotor,part,points,max:0,line:0,at:new Vector3()});
  }
  const stage=model.kind==='gondola';
  for(let i=0;i<stepCount*(stage?2:1);i++) {
    const time=period*(i%stepCount)/stepCount;
    if(i===stepCount){ spec.y=1.529; spec.travel=.55; }
    model.pose(spec,time,pose);
    for(let j=0; j<shapes.length;j++) {
      const shape=model.shapes[j];
      placeShape(shape,pose[shape.part],0,0,0,shapes[j]);
    }
    for(const piece of pieces) for(let copy=0;copy<(piece.rotor?4:1);copy++) {
      world.copy(pose[piece.part]);
      // Compare the 34 mm physical cable. Its partially transparent
      // subpixel coverage in distant views has no collision volume.
      if(piece.name==='lead_steel') world.scale(new Vector3(.031/.034,1,.031/.034));
      if(piece.rotor) {
        const x=copy&1?1:-1, z=copy&2?1:-1;
        world.multiply(rot.makeRotationY(x*z*time*107+x+z).setPosition(.505*x,.139,.361*z));
      }
      for(const p of piece.points) {
        P.copy(p).applyMatrix4(world);
        const {x,y,z}=P;
        if(stage&&i>=stepCount&&Math.abs(x)>1.87)throw Error(piece.name+' outside low basket clearance');
        let d=Infinity;
        for(const shape of shapes) {
          d=Math.min(d,gap(x,y,z,x,y,z,0,shape));
          if(d<=0) break;
        }
        tests++;
        if(Math.abs(x)<=.75 && d>piece.line) piece.line=d;
        if(d>piece.max) {
          piece.at.copy(p);
          piece.max=d;
          worst=Math.max(worst,d);
        }
      }
    }
  }
  const f=x=>x.toFixed(5);
  for(const {name,max,line,at} of pieces) console.log(name.padEnd(18), f(max), 'lane', f(line), 'at', at.toArray().map(f).join(' '));
}
console.log(stepCount,'poses per variant (both gondolas),',tests,'placed vertex tests, max', (worst*1000).toFixed(3),'mm');
if(worst>.04) process.exitCode=1;
