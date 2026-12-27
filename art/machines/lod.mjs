// node art/machines/lod.mjs from the project root. Decode exactly what ships.
// A material without a proxy keeps its near topology in the street reflection.
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions([EXTMeshoptCompression,KHRMeshQuantization])
  .registerDependencies({'meshopt.decoder':MeshoptDecoder});
const assets=new Map();
async function get(file) {
  if(!assets.has(file)){
    const doc=await io.read('public/machines/'+file+'.glb');
    assets.set(file,doc.getRoot().listNodes().filter(n=>n.getMesh()));
  }
  return assets.get(file);
}
const count=n=>n.getMesh().listPrimitives()[0].getIndices().getCount()/3;
async function audit(name,file,pairs){
  const nodes=await get(file);
  let near=0,far=0,mirror=0;
  for(const [fine,light,n=1] of pairs) {
    const fineSet=nodes.filter(o=>o.getName().startsWith(fine+'_'));
    const coarseSet=nodes.filter(o=>o.getName().startsWith(light+'_'));
    if(!fineSet.length || !coarseSet.length) throw Error('Missing part '+fine+' or '+light);
    for(const node of fineSet){
      const proxy=coarseSet.find(o=>o.getName()===node.getName().replace(fine+'_',light+'_'));
      if(proxy && String(proxy.getWorldMatrix())!==String(node.getWorldMatrix())) throw Error('Mirror transform '+node.getName());
      near+=n*count(node);
      mirror+=n*count(proxy??node);
    }
    for(const node of coarseSet)far+=n*count(node);
  }
  console.log(name.padEnd(12),...([near,far,mirror].map(x=>String(x).padStart(8))));
  if(near>60000||far>4000||mirror>4000)process.exitCode=1;
}
console.log('body             near      far   mirror');
await audit('crossing','saloon',[['crossing','crossing']]);
await audit('delivery','panelVan',[['delivery','deliveryFar']]);
for(const file of ['panelVan','compact','estate','saloon','covered']) await audit(file,file,[[file==='panelVan'?'van':file,'coarse']]);
await audit('lorry','freight',[['truck','chassis'],['platform','deck'],['arms','links'],['pump','barrel'],['piston','rod']]);
await audit('drone','freight',[['carrier','airframe'],['prop','prop',4]]);
await audit('signal','freight',[['beacon','head']]);
await audit('ledger','freight',[['sleeve','ledger'],['rag','rag']]);
await audit('cradle','freight',[['basket','stage']]);

// A full revolution sweeps a circular annulus inside the shroud. Use the
// inscribed radius of each polygon, and allow for the mesh quantisation.
const { Matrix4,Vector3,Ray }=await import('three');
const prop=(await get('freight')).find(n=>n.getName()==='prop_steel');
const blade=prop.getMesh().listPrimitives()[0].getAttribute('POSITION');
const m=new Matrix4().fromArray(prop.getWorldMatrix()),point=new Vector3(),values=[];
let tip=0,lower=Infinity;
for(let i=0;i<blade.getCount();i++){
  point.fromArray(blade.getElement(i,values)).applyMatrix4(m);
  tip=Math.max(tip,Math.hypot(point.x,point.z));
  lower=Math.min(lower,point.y+.139);
}
const guard=Math.min(.211*Math.cos(Math.PI/28),.215*Math.cos(Math.PI/14));
const clearances={guard:guard-tip-.00025,housing:.505-.29-tip-.00025,spokes:lower-.11-.00025};
console.log('Blade sweep clearance (mm)',Object.fromEntries(Object.entries(clearances).map(([k,v])=>[k,(v*1000).toFixed(2)])));
if(Math.min(...Object.values(clearances))<.004)throw Error('Rotor clearance');

// Distant windows are one-sided. Check winding on the decoded triangles,
// including both hands of the estate's small, wrapped stop-lamp lenses.
function exteriorArea(node,onlyLights=false,inspect) {
  const p=node.getMesh().listPrimitives()[0], positions=p.getAttribute('POSITION');
  const indices=p.getIndices().getArray(), world=new Matrix4().fromArray(node.getWorldMatrix());
  const vertices=Array.from({length:positions.getCount()},(_,i)=>
    new Vector3().fromArray(positions.getElement(i,values)).applyMatrix4(world));
  const colours=p.getAttribute('COLOR_0');
  const area={left:0,right:0,front:0,rear:0,stopLeft:0,stopRight:0};
  for(let i=0;i<indices.length;i+=3) {
    if(onlyLights){
      const rgb=colours.getElement(indices[i],values);
      if(rgb[0]<.034||rgb[0]<rgb[1]*4)continue;
    }
    const a=vertices[indices[i]],b=vertices[indices[i+1]],c=vertices[indices[i+2]];
    const normal=b.clone().sub(a).cross(c.clone().sub(a)).multiplyScalar(.5);
    const centre=a.clone().add(b).add(c).multiplyScalar(1/3);
    if(inspect)inspect(centre,normal,colours.getElement(indices[i],values),a,b,c);
    if(Math.abs(centre.x)>.68&&Math.abs(normal.x)>Math.abs(normal.z)){
      area[centre.x>0?'right':'left']+=Math.sign(centre.x)*normal.x;
    }else{
      area[centre.z>0?'rear':'front']+=Math.sign(centre.z)*normal.z;
    }
    if(centre.z>1.85)area[centre.x>0?'stopRight':'stopLeft']+=normal.z;
  }
  return area;
}
for(const file of ['saloon','compact','estate']){
  const nodes=await get(file);
  const area=exteriorArea(nodes.find(n=>n.getName()==='coarse_glass'));
  for(const face of ['left','right','front','rear']){
    if(area[face]<.22)throw Error(file+' exterior glass on '+face+' is missing or reversed');
  }
  if(file==='estate'){
    const lamps=exteriorArea(nodes.find(n=>n.getName()==='estate_rubber'),true);
    if(Math.min(lamps.stopLeft,lamps.stopRight)<.012)throw Error('Estate lens faces away from the street');
  }
}

// A flipped side would silently disappear with the common front-facing
// glass material. Check each side of every model in both detail levels.
for(const [file,names] of [
  ['panelVan',['van','coarse','delivery','deliveryFar']],
  ['saloon',['saloon','coarse','crossing']],
  ['compact',['compact','coarse']],
  ['estate',['estate','coarse']],
  ['freight',['truck','chassis']]
]){
  const nodes=await get(file);
  for(const id of names){
    const area=exteriorArea(nodes.find(n=>n.getName()===id+'_glass'));
    const minimum=Math.min(area.left,area.right,area.front);
    if(minimum<.22)throw Error('Glass on '+file+' '+id+' faces inward '+JSON.stringify(area));
  }
}

// Warning marks must keep facing the approach in the distant meshes.
// Measure their projected area in physical units after compression, so
// an inward face or the loss of a strip fails even with unchanged bounds.
const freight=await get('freight');
function reflectors(lorry,tray,drone) {
  const area={left:0,right:0,edge:0,return:0,port:0,starboard:0};
  const track=(name,visit)=>exteriorArea(freight.find(n=>n.getName()===name),false,visit);
  track(lorry+'_steel',({x,y,z},n,[r,g])=>{
    if(Math.abs(x)>1.09&&z>.048&&z<.062&&y>-.65&&n.z>0&&r>g*2.8)
      area[x<0?'left':'right']+=n.z;
  });
  track(tray+'_steel',({z},n,[r,g,b])=>{
    if(z>1.52&&r>.67&&g>.17&&b<.12){
      area.edge+=Math.max(0,n.z);
      area.return+=Math.max(0,n.y);
    }
  });
  track(drone+'_emitter',({x,y,z},n)=>{
    if(Math.abs(x)>.32&&z>.5&&y<.17)area[x<0?'port':'starboard']+=n.z;
  });
  return area;
}
const near=reflectors('truck','platform','carrier'),far=reflectors('chassis','deck','airframe');
for(const key of Object.keys(near)){
  if(near[key]<=0||far[key]<near[key]*.95)throw Error('Missing warning '+key+' '+near[key]+' m² vs '+far[key]+' m²');
}
console.log('Warning area, far / near',Object.fromEntries(Object.keys(near).map(k=>[k,(far[k]/near[k]).toFixed(2)])));

// One-sided marker lenses and stamped covers must read from either kerb.
// Catch winding errors after the crossing wheel normals have been packed.
const crossing=await get('saloon');
const lamps=exteriorArea(crossing.find(n=>n.getName()==='crossing_emitter'));
if(Math.min(lamps.left,lamps.right)<.009 || lamps.front<.030 || lamps.rear<.032)
  throw Error('Crossing lights face inward '+JSON.stringify(lamps));
const caps=[0,0,0,0];
exteriorArea(crossing.find(n=>n.getName()==='crossing_steel'),false,({x,y,z},n)=>{
  if(Math.abs(x)<.85 || Math.hypot(y-.304,z-(z<0?-1.421:1.374))>.082)return;
  caps[Number(x>0)+2*Number(z>0)]+=Math.sign(x)*n.x;
});
if(Math.min(...caps)<.020)throw Error('Reversed or missing crossing wheel cover '+caps);

// Compare each lower amber lens with the upper one directly above it.
// The lower edge has to keep its extra area even in the reflection.
for(const [file,name] of [['cargo','cargo'],['cargo','coarse'],['works','load']]){
  const nodes=await get(file), upper=[0,0,0,0], lower=[0,0,0,0];
  exteriorArea(nodes.find(n=>n.getName()===name+'_emitter'),false,({x,y,z},n)=>{
    (y<0?lower:upper)[Number(x>0)+2*Number(z>0)]+=Math.sign(z)*n.z;
  });
  const ratio=lower.map((a,i)=>a/upper[i]);
  console.log(name,'bottom / top amber area',ratio.map(r=>r.toFixed(2)));
  if(Math.min(...upper)<.002 || Math.min(...ratio)<1.5)throw Error('Hoist lens area '+name);
}

// Each side of the suspended platform has four low clearance lights.
// They must make one line beneath the net, including at the LOD switch.
for(const part of ['basket','stage']){
  const strips=Array(8).fill(0);
  exteriorArea(freight.find(n=>n.getName()===part+'_emitter'),false,({x,y,z},n)=>{
    if(Math.abs(y+.637)>.03)throw Error('Lamp off the toe board on '+part);
    strips[Number(x>0)+2*Number(z>0)+4*Number(Math.abs(x)>1.5)]+=Math.sign(z)*n.z;
  });
  if(Math.min(...strips)<.009)throw Error('Missing or reversed deck lamp on '+part);
}

// In the wet reference view the plate behind each car used to shine
// straight through the cabin. Trace centre and corners in model space.
// Only a hit from inside, close to the far pane, counts as a blind.
for(const [file,eye,exit,behind] of [
  ['compact',[3.167,1.833,-11.061],(u,v)=>[-.817,1.133+.04*v,.63+.17*u],p=>p.x<-.72],
  ['estate',[3.291,1.837,-16.713],(u,v)=>[.057*u,1.322+.031*v,1.746-.016*v],p=>p.z>1.4],
]){
  const nodes=await get(file),from=new Vector3(...eye);
  for(const part of [file,'coarse']){
    const rays=new Set();
    for(const u of [-1,0,1])for(const v of [-1,0,1])
      rays.add(new Ray(from,new Vector3(...exit(u,v)).sub(from).normalize()));
    exteriorArea(nodes.find(n=>n.getName()===part+'_rubber'),false,(centre,_normal,_rgb,a,b,c)=>{
      if(!behind(centre))return;
      for(const ray of rays)if(ray.intersectTriangle(a,b,c,true,point)&&behind(point))rays.delete(ray);
    });
    if(rays.size)throw Error(file+' '+part+' rear shade leaks '+rays.size+' sightlines');
  }
}

// Read both triangles of each plate from the packed asset. The red bits
// are 0/1 on the top edge and 2/3 below. Right cross up points outside.
// A rear door swings about its hinge before mesh quantisation.
let plates=0;
for(const [file,surfaces] of [
  ['estate',['estate_rubber','coarse_rubber']],
  ['saloon',['saloon_rubber','coarse_rubber','crossing_steel']],
  ['compact',['compact_rubber','coarse_rubber']],
  ['panelVan',['van_rubber','coarse_rubber','delivery_rubber','deliveryFar_rubber']],
  ['freight',['truck_steel','chassis_steel']],
  ['works',[]],['cargo',[]],['covered',[]]
]){
  const nodes=await get(file);
  for(const name of surfaces)if(!nodes.some(n=>n.getName()===name))throw Error(file+' missing '+name);
  for(const node of nodes){
    const name=node.getName();
    if(!/_(rubber|steel)$/.test(name))continue;
    const prim=node.getMesh().listPrimitives()[0], tint=prim.getAttribute('COLOR_0');
    const pos=prim.getAttribute('POSITION'),world=new Matrix4().fromArray(node.getWorldMatrix());
    const corners=[new Map(),new Map()], tags=new Map();
    for(let i=0;i<tint.getCount();i++){
      const [r,g,b]=tint.getElement(i,values);
      if(g>=.002||b<=.999)continue;
      const p=new Vector3().fromArray(pos.getElement(i,values)).applyMatrix4(world);
      const corner=Math.floor(r*8)-(file==='freight'?4:0), end=Number(p.z>0);
      if(corner<0||corner>3||corners[end].has(corner)||!surfaces.includes(name))throw Error(file+' '+name+' invalid corner');
      corners[end].set(corner,p);tags.set(i,end);
    }
    if(!surfaces.includes(name))continue;
    const triangles=[0,0],ix=prim.getIndices().getArray();
    for(let i=0;i<ix.length;i+=3) {
      const end=tags.get(ix[i]);
      if(end===undefined)continue;
      if(tags.get(ix[i+1])!==end||tags.get(ix[i+2])!==end)throw Error(name+' torn plate');
      triangles[end]++;
    }
    for(const end of [0,1]){
      const lookup=corners[end];
      if(lookup.size!==4||triangles[end]!==2)throw Error(name+' missing plate '+end);
      const right=lookup.get(1).clone().sub(lookup.get(0)), up=lookup.get(0).clone().sub(lookup.get(2));
      const normal=right.clone().cross(up).normalize(), expected=new Vector3(0,0,end?1:-1);
      if(end&&name.startsWith('delivery'))expected.applyAxisAngle(new Vector3(0,1,0),1.713);
      if(Math.abs(right.length()-.306)>.001||Math.abs(up.length()-.134)>.001||up.y<.133||
         normal.dot(expected)<.995)throw Error(file+' '+name+' distorted or reversed plate '+end);
      plates++;
    }
  }
}
console.log(plates,'plate faces with upright outward lettering');
