import {BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Texture, Vector3} from 'three';
import {expect, it} from 'vitest';
import type {FrameInfo, GameContext, HelperKind} from '../../contracts';
import {create} from './index';
import {rainFilm, tool} from './helpers';
import placements from './placements.json';

it('keeps checks, the open window and the suspended tool on the street at every 400 m shift',async()=>{
  const module=create(), world=new Group();
  const material=new MeshBasicMaterial(), texture=new Texture();
  const gltf=()=>{
    const scene=new Group();
    for(const name of new Set(placements.map(p=>p.name)))for(const suffix of ['','Far']){
      const m=new Mesh(new BoxGeometry(),material);
      m.name=name+suffix;
      scene.add(m);
    }
    return {scene};
  };
  const position=new Vector3(), camera=new Vector3();
  const helper={kind:'coil',at:15,y:4,taken:false,id:3};
  const token={at:11,y:5,taken:false,id:2};
  const delivery={id:0,at:24,hatch:{name:'36 floor 2 window 6',x:7.62,y:5,width:1.1,height:1.46},state:'open'};
  const piece={startDistance:0,length:141,tokens:[token],deliveries:[delivery],helpers:[helper]};
  const flight={distance:0,position};
  const ctx={world,pieces:[piece],interpolated:flight,camera:{position:camera},
    street:{roadHeight:()=>0},assets:{gltf,texture:()=>texture},materials:{get:()=>material},
    light:{kit:{addLamp:()=>({candela:0,remove(){}})}}} as unknown as GameContext;
  await module.init(ctx);
  const frame={time:1.5} as FrameInfo;
  const at=(key:string)=>{
    const o=world.getObjectByName('objects.'+key) as InstancedMesh;
    const local=new Matrix4();
    expect(o.visible).toBe(true);
    o.getMatrixAt(0,local);
    const pin=key==='token.brass'?.128:0;
    return new Vector3(0,pin,0).applyMatrix4(local.premultiply(o.matrixWorld));
  };
  for (let i=0;i<4;i++) {
    const d=400*i;
    piece.startDistance=flight.distance=d;
    token.at=d+11; helper.at=d+15; delivery.at=d+24;
    if(i>0)for(const child of world.children)child.position.z+=400;
    module.render!(ctx,frame);
    world.updateMatrixWorld(true);
    expect(at('token.brass').distanceTo(new Vector3(0,5.128,-11))).toBeLessThan(1e-5);
    expect(at('hatch.frame').z).toBe(-24);
    expect(at('helper.spool').z).toBeCloseTo(-15,4);
    expect(at('helper.line').y).toBeCloseTo(4.277,4);
    expect(at('helper.span').z).toBeCloseTo(-15,4);
    expect(world.children.every(o=>Math.abs(o.position.z)<30)).toBe(true);
  }
  helper.taken=true;
  module.render!(ctx,frame);
  expect(world.getObjectByName('objects.helper.spool')?.visible).toBe(false);
  expect(world.getObjectByName('objects.helper.line')?.visible).toBe(false);
  expect(world.getObjectByName('objects.helper.span')?.visible).toBe(true);
  module.dispose();
  expect(world.children.length).toBe(0);
  material.dispose();
  texture.dispose();
});

it('keeps the hanging tools inside their 600 mm envelope with a common suspension point',()=>{
  for(const kind of ['coil','secondSkin','longExposure'] as HelperKind[]) {
    const shape=tool(kind), b=shape.boundingBox!;
    let faces=shape.getAttribute('position').count/3;
    if(kind==='secondSkin'){
      const sheet=rainFilm();
      sheet.computeBoundingBox();
      b.union(sheet.boundingBox!);
      faces+=sheet.getAttribute('position').count/3;
      sheet.dispose();
    }
    expect(b.getSize(new Vector3()).toArray().every(v=>v<.6)).toBe(true);
    expect(b.max.y).toBeCloseTo(.281,4);
    expect(faces).toBeLessThan(9000);
    shape.dispose();
  }
});
