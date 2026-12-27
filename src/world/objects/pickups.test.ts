import { Matrix4, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { GameContext, MaterialRequest } from '../../contracts';
import { dispatch, dispatchWidth, polish } from './dispatch';
import { blindDrop, lampSwing, pickups } from './pickups';

describe('claim checks and addresses', () => {
  it('reads 18 from outside either face on both meshes, even at either limit of the swing',()=>{
    const fine=dispatch(),coarse=fine.userData['coarse'] as typeof fine;
    const material=new MeshBasicMaterial();
    for(const [g,limit] of [[fine,1380],[coarse,232]] as const){
      expect(g.index!.count/3).toBeLessThanOrEqual(limit);
      const mesh=new Mesh(g,material);
      for(const side of [-1,1])for(const slope of [-1,1]){
        mesh.rotation.set(.103*slope,.522*slope,0,'YXZ');
        mesh.updateMatrixWorld();
        // Millimetres in the reader's axes. Check the first surface hit
        // with normal back-face culling, including the holes of the eight.
        const raised=(x:number,y:number)=>{
          const origin=mesh.localToWorld(new Vector3(side*x*.001,y*.001,side*.01663));
          origin.z+=side;
          const hit=new Raycaster(origin,new Vector3(0,0,-side)).intersectObject(mesh)[0];
          return Math.abs(mesh.worldToLocal(hit.point).z)>.0165;
        };
        expect(raised(-97,6)).toBe(true);
        expect(raised(-97,35)).toBe(false);
        expect(raised(-60,-80)).toBe(true);
        expect(raised(-91,-80)).toBe(false);
        expect(raised(59,-7)).toBe(false);
        expect(raised(59,-88)).toBe(false);
        expect(raised(65,-45)).toBe(true);
        expect(raised(89,-88)).toBe(true);
      }
      g.dispose();
    }
    material.dispose();
  });
  it('spreads the reflection across both faces of the brass',()=>{
    const g=dispatch(),p=g.getAttribute('position'),n=g.getAttribute('normal');
    const left=[1,1],right=[-1,-1];
    for(let i=0;i<p.count;i++){
      const z=p.getZ(i);
      if(Math.abs(Math.abs(z)-.012)>1e-6)continue;
      const side=z>0?0:1,nz=n.getZ(i);
      expect(nz*Math.sign(z)).toBeGreaterThan(.84);
      const tilt=n.getX(i)/Math.abs(nz);
      expect(tilt).toBeCloseTo(.35*p.getX(i)/.15,5);
      expect(n.getY(i)/Math.abs(nz)).toBeCloseTo(.35*p.getY(i)/.22,5);
      left[side]=Math.min(left[side],tilt);
      right[side]=Math.max(right[side],tilt);
    }
    for(const side of [0,1]){
      expect(left[side]).toBeLessThan(-.28);
      expect(right[side]).toBeGreaterThan(.28);
    }
    g.userData['coarse'].dispose();
    g.dispose();
  });
  it('keeps a clean polished roll around both faces',()=>{
    const g=dispatch(),p=g.getAttribute('position'),uv=g.getAttribute('uv'),color=g.getAttribute('color');
    const tex=polish(),data=tex.image.data!;
    // Compare the outer bevel with the recessed field, sampling the same
    // linearly filtered ORM as the material. The rim should stay metallic.
    const sides=[0,0];
    for(let i=0;i<p.count;i++){
      const z=p.getZ(i);
      if(Math.abs(Math.abs(z)-.0162)>1e-6)continue;
      const mix=uv.getX(i)*tex.image.width-.5;
      expect(mix).toBeGreaterThanOrEqual(0);
      expect(mix).toBeLessThan(1);
      expect(data[1]+mix*(data[5]-data[1])).toBeLessThan(.35*255);
      expect(data[2]+mix*(data[6]-data[2])).toBeGreaterThan(.9*255);
      expect(color.getZ(i)).toBeGreaterThan(.95);
      sides[z>0?0:1]++;
    }
    expect(sides[0]).toBeGreaterThan(0);
    expect(sides[0]).toBe(sides[1]);
    expect(data[5]/255).toBeCloseTo(.43,2);
    expect(data[9]/255).toBeCloseTo(.55,2);
    tex.dispose();
    g.userData['coarse'].dispose();
    g.dispose();
  });
  it('casts 18 on each face with a single hole for the strap',()=>{
    const g=dispatch(), index=g.index!.array;
    expect(index.length/3).toBeLessThan(1400);
    const edges=new Set<string>();
    for (let j=0;j<index.length;j++) {
      const a=index[j],b=index[j-j%3+(j+1)%3];
      edges.add(a+'-'+b);
    }
    expect(edges.size).toBe(index.length);
    for(const e of edges) if (!edges.has(e.split('-').reverse().join('-'))) throw Error('open edge '+e);
    // The only through hole belongs to the strap.
    expect(g.getAttribute('position').count-edges.size/2+index.length/3).toBe(0);
    const pos=g.getAttribute('position');
    expect(Math.min(...g.getAttribute('color').array)).toBeGreaterThan(0);
    const stamps=[new Set<string>(),new Set<string>()];
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      if(Math.abs(z)<.0166||Math.abs(z)>.01665)continue;
      stamps[z<0?1:0].add((x*Math.sign(z)).toFixed(5)+' '+y.toFixed(5));
    }
    expect(stamps[0].size).toBeGreaterThan(40);
    expect(stamps[0]).toEqual(stamps[1]);
    const mirror=g.userData['coarse'];
    expect(mirror.index.count/3).toBeLessThan(250);
    expect(mirror.boundingBox.max.y).toBeCloseTo(g.boundingBox!.max.y,2);
    expect(mirror.boundingSphere.radius).toBeCloseTo(g.boundingSphere!.radius,2);
    mirror.dispose();
    g.dispose();
  });
  it('keeps the lit tray and lantern when the jamb hides the room down the street',()=>{
    const camera=new PerspectiveCamera(44,16/9),material=new MeshBasicMaterial();
    const delivery={id:2,state:'open',at:85,hatch:{x:7.62,y:6,width:1.16,height:1.4}};
    const ctx={camera,world:new Object3D(),light:{},materials:{get:()=>material},
      pieces:[{startDistance:0,helpers:[],deliveries:[delivery],tokens:[]}],
      interpolated:{distance:0,position:new Vector3()},street:{roadHeight:()=>0}};
    const visible=new Set<string>();
    const render=pickups(ctx as unknown as GameContext,(name,geo)=>{
      geo.userData['coarse']?.dispose();
      geo.dispose();
      return name;
    },name=>visible.add(name));
    const check=(fine:boolean)=>{
      visible.clear();
      render(.5);
      for(const part of ['tray2','blind2','burner','wall2','frame','lantern2'])
        expect(visible.has('hatch.'+part)).toBe(true);
      for(const part of ['roller','hem','room2','bulb'])expect(visible.has('hatch.'+part)).toBe(fine);
    };
    check(false);
    camera.zoom=3;
    camera.updateProjectionMatrix();
    check(true);
    camera.zoom=1;
    camera.updateProjectionMatrix();
    camera.position.x=-7;
    check(true);
    camera.position.set(0,0,-52);
    check(true);
    render.dispose();
    material.dispose();
  });
  it('turns the cast brass checks, turns the two trays into the road, follows origin changes and clears taken items', () => {
    const left={id:0,state:'open',at:27,hatch:{x:-7.62,y:6,width:1.4,height:1}};
    const right={id:1,state:'open',at:40,hatch:{x:7.62,y:4,width:1.2,height:1.6}};
    const token={id:1,taken:false,at:25,y:4};
    const position=new Vector3(0,0,-20);
    const material=new MeshBasicMaterial();
    const bulbs:Array<{candela:number;remove:()=>void}>=[];
    const ctx={world:new Object3D(),camera:{position:new Vector3(0,5,-20)},
      light:{kit:{addLamp:()=>{ const lamp={candela:0,remove() { this.candela=-1; }}; bulbs.push(lamp); return lamp; }}},
      interpolated:{distance:20,position},street:{roadHeight:()=>.1},
      materials:{get:(request:MaterialRequest)=>{
        if(request.key==='objects.dispatch'){
          expect(request.id).toBe('brass');
          expect(request.params?.nits).toBeUndefined();
          expect(request.maps?.emissive).toBeUndefined();
        }
        return material;
      }},pieces:[{startDistance:0,helpers:[],deliveries:[left,right],tokens:[token]}]};
    const matrices=new Map<string,Matrix4[]>();
    let fittings=0, mostFurniture=0;
    const hardware=[0,0,0,0];
    const render=pickups(ctx as unknown as GameContext,(name,geometry)=>{
      matrices.set(name,[]);
      if (name.startsWith('token.')) {
        expect(name).toEqual('token.brass');
        geometry.computeBoundingBox();
        const box=geometry.boundingBox!;
        expect(box.max.x-box.min.x).toBeCloseTo(dispatchWidth,4);
        expect(box.max.z-box.min.z).toBeCloseTo(.035,4);
        expect(box.max.y-box.min.y).toBeCloseTo(.44,4);
      }
      if(name.startsWith('hatch.')){
        const n=(geometry.index?.count??geometry.getAttribute('position').count)/3;
        // One room, one wall and either the burning or the cold lamp.
        const variant=name.match(/^hatch\.(?:tray|blind|lantern)([0-3])$/);
        if(variant)hardware[Number(variant[1])]+=n;
        else if(name.startsWith('hatch.room'))mostFurniture=Math.max(mostFurniture,n);
        else if(!['hatch.wall1','hatch.wall2','hatch.cold'].includes(name)) fittings+=n;
      }
      if (name==='hatch.frame') {
        geometry.computeBoundingBox();
        // Through the deepest 41 cm recess.
        expect(geometry.boundingBox!.min.z).toBeLessThan(-.41);
      }
      geometry.dispose();
      return name;
    },(name,m)=>matrices.get(name)!.push(m.clone()));
    for(const kit of hardware) {
      expect(kit).toBeGreaterThan(0);
      expect(fittings+mostFurniture+kit).toBeLessThanOrEqual(25000);
    }
    render(.5);
    const tags=matrices.get('token.brass')!;
    const checkStrap=(tag:Matrix4,z:number)=>{
      const pin=new Vector3(0,.128,0).applyMatrix4(tag);
      expect(pin.distanceTo(new Vector3(0,4.228,z))).toBeLessThan(1e-9);
      expect(tag.elements[0]).toBeGreaterThanOrEqual(Math.cos(Math.PI/6));
      expect(tag.elements[5]).toBeGreaterThanOrEqual(Math.cos(Math.PI/30));
    };
    checkStrap(tags[0],-25);
    for (const part of ['tray','lantern','blind']) {
      expect(hardware.map((_,kind)=>matrices.get('hatch.'+part+kind)?.length)).toEqual([1,1,0,0]);
    }
    const frames=matrices.get('hatch.frame')!;
    expect(frames.length).toBe(2);
    expect(new Vector3(0,0,1).transformDirection(frames[0]).x).toBeCloseTo(1);
    expect(new Vector3(0,0,1).transformDirection(frames[1]).x).toBeCloseTo(-1);
    expect(bulbs.map(b=>b.candela)).toEqual([9.5,9.5,0,0,465]);
    position.z+=200;
    left.state='done';
    right.state='missed';
    render(1.8);
    checkStrap(tags[1],175);
    expect(tags[1].elements[2]).not.toBeCloseTo(tags[0].elements[2],5);
    expect(frames.length).toBe(4);
    expect(bulbs.map(b=>b.candela)).toEqual([9.5,0,0,0,0]);
    const parcel=matrices.get('hatch.parcel')!;
    expect(parcel.length).toBe(1);
    expect(there(parcel[0])[0]).toBeCloseTo(-7.33);
    expect(there(parcel[0])[1]).toBeCloseTo(5.745);
    expect(there(parcel[0])[2]).toBeCloseTo(173);
    token.taken=true;
    render(2);
    expect(tags.length).toBe(2);
    expect(lampSwing(.187)).toBeCloseTo(.35,3);
    expect(lampSwing(2)).toBe(0);
    expect(blindDrop(1.2)).toBe(blindDrop(0));
    expect(blindDrop(1.6)).toBeGreaterThan(.94);
    render(3.5);
    expect(bulbs.map(b=>b.candela)).toEqual([0,0,0,0,0]);
    expect(parcel.length).toBe(3);
    ctx.interpolated.distance=39.001;
    render(4);
    expect(parcel.length).toBe(3);
    render.dispose();
    expect(ctx.world.children.length).toBe(0);
    expect(bulbs.every(b=>b.candela===-1)).toBe(true);
    material.dispose();
  });
});

function there(m:Matrix4) { return new Vector3().setFromMatrixPosition(m).toArray(); }
