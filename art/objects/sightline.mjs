// CPU geometry checks against the exported meshes. No renderer.
// Use --measure with yard.mjs --measure before baking new occlusion.
import {rolldown} from 'rolldown';
import {readFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Frustum,Group,Matrix4,MeshBasicMaterial,PerspectiveCamera,Texture} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'meshoptimizer';
import {profile,crossingAt,BLOCKS,CROSSINGS} from './stations.mjs';
mkdirSync('out/S2/yard',{recursive:true});
const bridge=await rolldown({input:'src/world/objects/fixed.ts',external:['three','three/webgpu']});
await bridge.write({file:'out/S2/yard/street.mjs',format:'es'});
await bridge.close();
const {fixed}=await import('../../out/S2/yard/street.mjs');
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const folder=process.argv.includes('--measure')?'out/S2/yard/':'public/objects/';
const data=async url=>{
  const path=url.slice('objects/'.length);
  const b=readFileSync((path==='yard.glb'?folder:'public/objects/')+path);
  return loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
};
const camera=new PerspectiveCamera(41,16/9,.025,160);
const material=new MeshBasicMaterial(),texture=new Texture();
const ctx={camera,assets:{gltf:data,texture(){return texture;}},materials:{get(){return material;}},light:{},street:{ground(x,z,hit){
  const p=intervals.find(t=>-z>=t.startDistance&&-z<t.startDistance+t.length);
  if(!p)return false;
  const height=(u,v)=>{
    const a={height:0};
    if(!p.crossing)return profile(u);
    crossingAt(p.crossing,u,-v-p.startDistance,a);
    return a.height;
  };
  const y=hit.height=height(x,z);
  hit.normal.set(y-height(x+.01,z),.01,y-height(x,z+.01)).normalize();
  return true;
}}};
const owner=fixed(ctx),scene=new Group();
const intervals=[];
let startDistance=0;
for(let j=0;j<2;j++)for(const key of ['canalGrand','grand','broomeSpring','spring']){
  const block=key in BLOCKS?key:undefined,crossing=block?undefined:key;
  const length=(BLOCKS[key]??CROSSINGS[key]).length;
  const entry=new Matrix4().makeTranslation(0,0,-startDistance);
  intervals.push({block,crossing,entry,length,startDistance,id:intervals.length,seed:1});
  startDistance+=length;
}
await owner.init();
const clock=performance.now();
for(const piece of intervals){
  const anchor=new Group();
  anchor.matrixAutoUpdate=false;
  anchor.matrix.copy(piece.entry);
  scene.add(anchor);
  anchor.add(owner.prepare(piece));
}
console.log('Eight pieces prepared in',Math.round(performance.now()-clock),'ms');
scene.updateMatrixWorld(true);
const bounds=new Frustum();
const view=new Matrix4();
function look(d,verbose=false){
  camera.position.set(.15,2.35,-d);
  camera.updateMatrixWorld();
  bounds.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  owner.render();
  let draws=0,tris=0;
  const costs={};
  scene.traverseVisible(o=>{
    if(!o.geometry||!bounds.intersectsObject(o))return;
    draws++;
    const count=Math.min(o.geometry.index.count,o.geometry.drawRange.count)/3*(o.count??1);
    tris+=count;
    costs[o.name]=(costs[o.name]??0)+count;
  });
  if(verbose)console.log(d,draws,tris,costs);
  return {d,draws,tris};
}
const sample=[];
for(let at=57;at<=375;at+=2)sample.push(look(at));
const worst=sample.slice().sort((a,b)=>b.tris-a.tris)[0];
console.log('Fixed draws max',Math.max(...sample.map(x=>x.draws)),'median',sample.map(x=>x.draws).sort((a,b)=>a-b)[80]);
console.log('Fixed triangles max',worst,'median',sample.map(x=>x.tris).sort((a,b)=>a-b)[80]);
look(57,true);
look(worst.d,true);
const leaf=scene.getObjectByName('objects.tree');
const transitions=new Set();
for(let offset=23;offset<36;offset+=.15){
  look(115.771-offset);
  transitions.add(leaf.geometry.drawRange.count);
}
console.log('Crown ranges',transitions.size);
assert(transitions.size>=24);
owner.dispose();
texture.dispose();
material.dispose();
