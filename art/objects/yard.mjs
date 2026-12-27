// Offline library. 1. node art/objects/yard.mjs --raw
// 2. $Q blender -b --factory-startup --python art/objects/occlude.py
// 3. node art/objects/yard.mjs
import { Matrix4, Vector3 } from 'three';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { writeFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { model } from './detail.mjs';
import { trayContact } from './contact.mjs';
import { cart } from './vendor.mjs';
import { bicycle,bicycleBlue } from './courier.mjs';
import { sacks, cardboard, litter } from './refuse.mjs';
import {oranges,empties,board,hawser} from './market.mjs';
import {handles,vault} from './hardware.mjs';
import {postbox,newsbox,evening,parking,parkingShort,cone} from './boxes.mjs';
import {tree,planter} from './trees.mjs';
import {gutter,leaves,serviceBox,doormat,sill} from './sweep.mjs';
import {broom,trolley,dairy} from './porters.mjs';
const makes=[cart,bicycle,bicycleBlue,sacks,cardboard,litter,oranges,empties,board,hawser,
  handles,vault,postbox,newsbox,evening,parking,parkingShort,cone,tree,planter,broom,trolley,dairy,gutter,leaves,serviceBox,doormat,sill];

const dir='out/S2/yard/', raw=process.argv.includes('--raw'),preview=process.argv.includes('--measure');
const trial=preview||process.argv.includes('--trial');
const out=trial?dir:'public/objects/';
mkdirSync(dir,{recursive:true});
await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({'meshopt.encoder':MeshoptEncoder});
function build() {
  const doc=new Document().setLogger(new Logger(Logger.Verbosity.ERROR)),
    buffer=doc.createBuffer(), scene=doc.createScene(),
    finish=doc.createMaterial('sidewalk').setMetallicFactor(.22).setRoughnessFactor(.48);
  function append(g,name,phase=false) {
    const attr=(array,size)=>doc.createAccessor().setArray(array).setBuffer(buffer)
      .setType(size===1?'SCALAR':'VEC'+size);
    const prim=doc.createPrimitive().setMaterial(finish).setIndices(attr(g.index.array,1));
    for(const [key,semantic] of Object.entries({position:'POSITION',normal:'NORMAL',color:'COLOR_0',uv:'TEXCOORD_0',tangent:'TANGENT'})){
      const a=g.attributes[key];
      prim.setAttribute(semantic,attr(a.array,a.itemSize));
    }
    if(phase && g.userData.stages)prim.setAttribute('_STAGE',attr(g.userData.stages,1));
    const mesh=doc.createMesh(name).addPrimitive(prim);
    scene.addChild(doc.createNode(name).setMesh(mesh));
  }
  return {doc,append};
}
const book=build(),manifest=[];
for(const make of makes) {
  const name=make.name, tris=[];
  for(const fine of [true,false]) {
    const part=model(fine);
    make(part);
    const g=part.finish(), key=name+(fine?'':'Far');
    tris.push(g.index.count/3);
    const {position,normal,color}=g.attributes;
    const dims=Buffer.from(new Uint32Array([position.count,g.index.count/3]).buffer);
    const data=Buffer.concat([dims,Buffer.from(position.array.buffer),Buffer.from(normal.array.buffer),
      Buffer.from(new Uint32Array(g.index.array).buffer)]);
    const id=key+(name==='tree'?'-canopy-':'-')+createHash('sha256').update(data).digest('hex').slice(0,10);
    if(raw) {
      writeFileSync(dir+id+'.bin',data);
      manifest.push(id);
      continue;
    }
    const ao=preview?new Uint8Array(position.count).fill(240):readFileSync(dir+id+'.ao');
    assert.equal(ao.length,position.count);
    for(let i=0;i<ao.length;i++) {
      let k=ao[i]/255;
      if(name==='tree'&&position.getY(i)>1.8){
        const r=Math.hypot(position.getX(i)-.06,position.getZ(i)-.07);
        const outer=Math.min(1,.68*r+Math.max(0,position.getY(i)-4.25)*.53);
        k*=.21+.83*outer**1.8;
      }
      color.setXYZ(i,color.getX(i)*k,color.getY(i)*k,color.getZ(i)*k);
    }
    if(key==='cart'){
      trayContact(g);
      tris[0]=g.index.count/3;
    }
    if(fine&&!trial) {
      const plain=build();
      plain.append(g,key);
      await io.write('art/objects/'+name+'.glb',plain.doc);
      if(name==='vault'){
        // No. 79 has a deeper opening running across the pavement. Reuse
        // the same vertices in the game. Give the light bake a plain mesh.
        const west=build(), fit=new Matrix4().makeRotationZ(-Math.atan(.02))
          .scale(new Vector3().setScalar(1.19)).multiply(new Matrix4().makeRotationX(-.02));
        west.append(g.clone().applyMatrix4(fit),'vaultWest');
        await io.write('art/objects/vaultWest.glb',west.doc);
        writeFileSync('src/world/objects/vaultWest.json',JSON.stringify(fit.toArray())+'\n');
      }
    }
    book.append(g,key,true);
  }
  console.log(name,...tris);
  assert(tris[0]<=25000 && tris[1]<=tris[0]*.1,name+' violates triangle allowance');
}
if(raw)writeFileSync(dir+'parts.txt',manifest.join('\n'));
else {
  await book.doc.transform(meshopt({encoder:MeshoptEncoder,level:'high',quantizePosition:16,
    quantizeTexcoord:15,quantizeNormal:12,quantizeColor:8,quantizationVolume:'mesh'}));
  const path=out+'yard.glb';
  await io.write(path,book.doc);
  console.log(path,statSync(path).size,'bytes');
}
