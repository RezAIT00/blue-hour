// Local, CPU only. Verify source/instance agreement before requesting a render.
import { readFileSync } from 'node:fs';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const art='art/objects/', base='public/objects/', runtime='src/world/objects/';
for (const path of ['placements.json','solids.json']) {
  assert(readFileSync(art+path).equals(readFileSync(runtime+path)),path+' has not been copied to src');
}
const places=JSON.parse(readFileSync(art+'placements.json'));
const shapes=JSON.parse(readFileSync(art+'solids.json'));
let size=0, first=0, packedFirst=0;
function asset(name) {
  const b=readFileSync(base+name);
  size+=b.length;
  if (!name.includes('.4k.')) {
    first+=b.length;
    packedFirst+=name.endsWith('.glb')?Math.min(b.length,gzipSync(b).length+4):b.length;
  }
  return b;
}
function triangles(b,name) {
  assert.equal(b.readUInt32LE(8),b.length);
  const gltf=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  const mesh=gltf.meshes.find(m=>!name||m.name===name);
  assert(mesh,'missing mesh '+name);
  if(!name)assert.equal(gltf.meshes.length,1);
  if(name)assert(gltf.nodes.some(n=>n.name===name),'missing node '+name);
  assert.equal(mesh.primitives.length,1);
  const [p]=mesh.primitives;
  for (const attr of ['POSITION','NORMAL','TEXCOORD_0','TANGENT']) assert(attr in p.attributes,attr);
  return gltf.accessors[p.indices].count/3;
}
const yard=asset('yard.glb');
const packed=new Set();
console.log('Shared yard mesh library',yard.length);
for (const name of new Set(places.map(p=>p.name))) {
  assert(shapes[name]?.length,name+' has no collision shapes');
  const oldSize=size, oldFirst=first;
  const glass=name==='crook' ? 16*8*2 : 0;
  const shared=!['hydrant','crook','standpipe'].includes(name);
  const mesh=name==='vaultWest'?'vault':name;
  const near=(shared?triangles(yard,mesh):triangles(asset(name+'.glb')))+glass;
  const far=(shared?triangles(yard,mesh+'Far'):triangles(asset(name+'-far.glb')))+glass;
  assert.equal(near-glass,triangles(readFileSync(art+name+'.glb')),name+' blocker');
  assert(near<=25000 && far<=.1*near,name+' triangle allowance');
  const textures=shared?'yard':name;
  if(!packed.has(textures))for (const t of ['c','n','orm']) for (const suffix of ['', '.4k']) {
    const path=textures+'_'+t+suffix+'.ktx2';
    const b=asset(path);
    const w=b.readUInt32LE(20), h=b.readUInt32LE(24);
    assert(w>0 && w===h && w<=2048,path);
    const levels=b.readUInt32LE(40);
    assert.equal(levels,1+Math.log2(w),path+' mip count');
    for(let i=0;i<levels;i++) {
      const at=80+24*i;
      assert(b.readBigUInt64LE(at)+b.readBigUInt64LE(at+8)<=BigInt(b.length),path+' incomplete level '+i);
    }
  }
  packed.add(textures);
  console.log({name,near,far,initialBytes:first-oldFirst,totalBytes:size-oldSize});
}
assert(first<=6*2**20 && size<=50*2**20);
console.log('S2 packed first',packedFirst,'bytes, MiB',(packedFirst/2**20).toFixed(3));
console.log('S2 MiB first / whole', (first/2**20).toFixed(3),(size/2**20).toFixed(3));
