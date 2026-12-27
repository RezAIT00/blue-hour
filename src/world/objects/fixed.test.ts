import {BoxGeometry, BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Texture, Vector3} from 'three';
import {expect, it, vi} from 'vitest';
import * as sections from './sections';
import * as contact from './settle';
import type {GameContext, GroundHit, MaterialRequest, StreetPiece} from '../../contracts';
import {fixed} from './fixed';
import placements from './placements.json';

function model(material:MeshBasicMaterial) {
  const scene=new Group();
  for (const name of new Set(placements.map(p=>p.name)))for(const suffix of ['','Far']){
    const mesh = new Mesh(new BoxGeometry(.2,.5,.1),material);
    mesh.name=name+suffix;
    mesh.scale.setScalar(suffix?1.2:1);
    scene.add(mesh);
  }
  return {scene};
}

it('keeps the transforms, contacts, bounds and reflection LOD through a change of origin and a return to this block',async()=>{
  const material=new MeshBasicMaterial(), texture=new Texture();
  const shelter=new MeshBasicMaterial();
  const camera={position:new Vector3(0,1,-78),projectionMatrix:new Matrix4()};
  let count=0,lit=0;
  const ctx={
    camera,
    assets:{gltf:()=>model(material),texture:()=>texture},
    materials:{get:({key,params}:MaterialRequest)=>{
      if(key==='objects.shelter'){
        expect(params?.wet).toBe(0);
        return shelter;
      }
      if(key==='objects.yard')expect(params?.wet).toBeGreaterThan(0);
      return material;
    }},
    street:{ground(x:number,_z:number,hit:GroundHit){
      hit.height=.06+.02*(Math.abs(x)-4.2);
      hit.normal.set(-.02*Math.sign(x),1,0).normalize();
      return true;
    }},
    light:{kit:{noMirrorLayer:2,addLamp(){lit++;return{remove(){lit--;}};},addContact(){count++;return{remove(){count--;}};}}},
  } as unknown as GameContext;
  const owner=fixed(ctx);
  await owner.init();
  const piece={entry:new Matrix4(),seed:1,id:0,startDistance:-38,block:'canalGrand',length:143.4} as StreetPiece;
  const group=owner.prepare(piece);
  owner.render();
  const cart=group.getObjectByName('objects.cart') as InstancedMesh;
  const grit=group.getObjectByName('objects.grit') as InstancedMesh;
  const before=grit.instanceMatrix.array.slice();
  // A bundle lies flat on the pavement, while either post is plumb.
  for(const name of ['cardboard','parking','parkingShort']){
    const node=group.getObjectByName('objects.'+name) as InstancedMesh;
    const pose=new Matrix4();
    node.getMatrixAt(0,pose);
    const x=pose.elements[12],u=new Vector3(0,1,0).transformDirection(pose);
    expect(u.x/u.y).toBeCloseTo(name==='cardboard'?-.02*Math.sign(x):0,5);
    expect(pose.elements[13]).toBeCloseTo(.06+.02*(Math.abs(x)-4.2),5);
    expect(group.getObjectByName(name+' contact')).toBeDefined();
  }
  expect(lit).toBe(1);
  expect(cart.frustumCulled).toBe(true);
  expect(cart.material).toBe(shelter);
  for(const k of ['gutter','pavement']) {
    const exposed=group.getObjectByName('objects.'+k) as InstancedMesh;
    expect(exposed.material).toBe(material);
  }
  expect(cart.boundingSphere?.center.z).toBeCloseTo(-78.37,4);
  const tree=group.getObjectByName('objects.tree') as InstancedMesh;
  expect(tree.material).toBe(shelter);
  camera.projectionMatrix.elements[0]=163/18;
  owner.render();
  const canopy=tree.geometry;
  const start=cart.instanceMatrix.version, pos=cart.geometry;
  expect(count).toBeGreaterThan(0);
  camera.position.z=5;
  camera.projectionMatrix.elements[0]=28/18;
  owner.render();
  expect(lit).toBe(0);
  expect(tree.geometry).toBe(canopy.userData['coarse']);
  camera.projectionMatrix.elements[0]=163/18;
  owner.render();
  expect(tree.geometry).toBe(canopy);
  camera.projectionMatrix.elements[0]=28/18;
  expect(cart.geometry).toBe(pos.userData['coarse']);
  piece.entry.makeTranslation(0,0,83);
  owner.render();
  expect(cart.geometry).toBe(pos);
  expect(cart.instanceMatrix.version).toBe(start);
  owner.release(0);
  expect(count).toBe(0);
  const openingVersion=grit.instanceMatrix.version;
  expect(owner.prepare({...piece,seed:9032})).toBe(group);
  expect(grit.instanceMatrix.version).toBe(openingVersion);
  expect(grit.instanceMatrix.array).toEqual(before);
  owner.release(0);
  expect(owner.prepare({...piece,id:1,startDistance:322,seed:270})).toBe(group);
  owner.render();
  expect(cart.instanceMatrix.version).toBe(start);
  expect(count).toBeGreaterThan(0);
  expect(grit.instanceMatrix.array).not.toEqual(before);
  const version=grit.instanceMatrix.version;
  owner.release(1);
  owner.prepare({...piece,id:2,startDistance:682,seed:270});
  expect(grit.instanceMatrix.version).toBe(version);
  owner.release(2);
  owner.prepare(piece);
  expect(grit.instanceMatrix.array).toEqual(before);
  owner.dispose();
  expect(lit).toBe(0);
  expect(count).toBe(0);
  texture.dispose();
  material.dispose();
  shelter.dispose();
});

it('packs each pavement and contact mesh at the opening reset and never again in pieces 0–12',async()=>{
  const material=new MeshBasicMaterial(),texture=new Texture();
  // Retain every piece. Force both blocks to recur four times, twice in
  // succession, so a free-list hit cannot conceal a rebuild.
  const order=['spring','canalGrand','grand','broomeSpring','spring','canalGrand','grand',
    'broomeSpring','broomeSpring','broomeSpring','canalGrand','canalGrand','spring'] as const;
  const lengths={canalGrand:143.4,broomeSpring:145.8,grand:15.1,spring:15.2};
  let startDistance=-60;
  const pieces:StreetPiece[]=order.map((name,id)=>{
    const isBlock=name==='canalGrand'||name==='broomeSpring',length=lengths[name];
    const piece={id,block:isBlock?name:null,crossing:isBlock?null:name,length,startDistance,
      seed:31+7919*id,entry:new Matrix4().makeTranslation(0,0,-startDistance),
      hazards:[],deliveries:[],tokens:[],helpers:[]};
    startDistance+=length;
    return piece;
  });
  let reset:(()=>void)|undefined;
  const camera={position:new Vector3(),projectionMatrix:new Matrix4()};
  const ctx={camera,light:{},pieces:pieces.slice(0,6),
    events:{on(type:string,fn:()=>void){
      if(type==='runReset')reset=fn;
      return ()=>{reset=undefined;};
    }},
    assets:{gltf:()=>model(material),texture:()=>texture},materials:{get:()=>material},
    street:{ground(x:number,_z:number,hit:GroundHit){
      hit.height=.06+.02*(Math.abs(x)-4.2);
      hit.normal.set(-Math.sign(x)*.02,1,0).normalize();
      return true;
    }},
  } as unknown as GameContext;
  const owner=fixed(ctx);
  await owner.init();
  const pack=vi.spyOn(sections,'section'),print=vi.spyOn(contact,'printing');
  const clone=vi.spyOn(BufferGeometry.prototype,'clone');
  try{
    reset!();
    expect(pack).toHaveBeenCalledTimes(16);
    expect(print).toHaveBeenCalledTimes(4);
    pack.mockClear();print.mockClear();clone.mockClear();
    const times:number[]=[];
    const groups=pieces.map(piece=>{
      const t=performance.now();
      const group=owner.prepare(piece);
      times.push(performance.now()-t);
      return group;
    });
    expect(Math.max(...times)).toBeLessThan(2);
    expect(new Set(groups).size).toBe(pieces.length);
    const grates=[1,3].map(i=>groups[i].getObjectByName('objects.vault') as InstancedMesh);
    expect(grates[0].geometry).toBe(grates[1].geometry);
    for(const [i,grate] of grates.entries()){
      expect(grate.count).toBe(2);
      const fit=new Matrix4();
      grate.getMatrixAt(0,fit);
      const along=new Vector3(1,0,0).transformDirection(fit);
      // At No. 36 the long edge runs along the street. At No. 79 the
      // same edge runs across the lot, with its fall towards the kerb.
      expect(along.z).toBeCloseTo(i?0:1,5);
      expect(along.y).toBeCloseTo(i?-.02:0,4);
      expect(fit.getMaxScaleOnAxis()).toBeCloseTo(i?1.19:1,5);
      for(const g of [grate.geometry,grate.geometry.userData['coarse']]){
        const p=g.getAttribute('position');
        for(let j=0;j<grate.count;j++){
          grate.getMatrixAt(j,fit);
          for(let v=0;v<p.count;v++)expect(
            grate.boundingSphere!.containsPoint(new Vector3().fromBufferAttribute(p,v).applyMatrix4(fit))
          ).toBe(true);
        }
      }
    }
    const all=(i:number)=>groups[i].children.filter((n):n is Mesh=>
      n.name==='objects.pavement'||n.name==='objects.contact');
    for(const i of [4,5,6,7,8,9,10,11,12]){
      const original=all(order.indexOf(order[i])),next=all(i);
      expect(next.length).toBe(original.length);
      for(const [j,m] of next.entries()){
        const a=original[j].geometry,b=m.geometry;
        expect(a.attributes).toBe(b.attributes);
        expect(a.index).toBe(b.index);
        expect(a.drawRange).not.toBe(b.drawRange);
      }
    }
    // Two simultaneous copies must select different subranges of both
    // shared buffers. Put the camera near the first and far from the second.
    pieces[1].entry.elements[14]=49;
    pieces[5].entry.elements[14]=-40;
    owner.render();
    for(const name of ['objects.pavement','objects.contact']){
      const first=groups[1].getObjectByName(name) as Mesh,second=groups[5].getObjectByName(name) as Mesh;
      expect(first.geometry.drawRange).not.toEqual(second.geometry.drawRange);
    }
    const grit=(i:number)=>(groups[i].getObjectByName('objects.grit') as InstancedMesh).instanceMatrix;
    expect(grit(1)).not.toBe(grit(5));
    expect(grit(1).array).not.toEqual(grit(5).array);
    for(const p of pieces)owner.release(p.id);
    reset!();
    for(const p of pieces)owner.prepare(p);
    expect(pack).not.toHaveBeenCalled();
    expect(print).not.toHaveBeenCalled();
    expect(clone).not.toHaveBeenCalled();
  }finally{
    pack.mockRestore();print.mockRestore();clone.mockRestore();
    owner.dispose();texture.dispose();material.dispose();
  }
  expect(reset).toBeUndefined();
});
