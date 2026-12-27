import {BoxGeometry, BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix4, Vector3} from 'three';
import {expect, it} from 'vitest';
import {crown, section} from './sections';

it('puts a distant section in the same place and orientation as the original instances',()=>{
  const geo=new BoxGeometry(.43,.65,.25);
  const original=[new Matrix4().makeRotationY(.71).setPosition(-6,.43,-1.67),
    new Matrix4().makeRotationY(-1.4).setPosition(6,.19,-17.6)];
  const {geometry,decode}=section(original.map(m=>({geo,matrix:m.clone()})),11);
  const a=geometry.getAttribute('position'),p=geo.getAttribute('position');
  const n=geometry.getAttribute('normal'),normal=geo.getAttribute('normal');
  const uv=geometry.getAttribute('uv'),source=geo.getAttribute('uv');
  const x=new Vector3(),y=new Vector3();
  for(let i=0;i<a.count;i++){
    const j=i%p.count,m=original[Math.floor(i/p.count)];
    x.fromBufferAttribute(a,i).applyMatrix4(decode);
    y.fromBufferAttribute(p,j).applyMatrix4(m);
    expect(x.distanceTo(y)).toBeLessThan(.00048);
    x.fromBufferAttribute(n,i);
    y.fromBufferAttribute(normal,j).transformDirection(m);
    expect(x.distanceTo(y)).toBeLessThan(.008);
    expect(uv.getX(i)).toBe(source.getX(j));
    expect(uv.getY(i)).toBe(source.getY(j));
  }
  geo.dispose();
  geometry.dispose();
});

it('draws every blade once throughout a crown transition, without changing buffers',()=>{
  function sample(fine:boolean) {
    const v:number[]=[],uv:number[]=[],stage:number[]=[],idx:number[]=[];
    for(let k=24;k>0;k--){
      const y=k*.02,start=v.length/3;
      v.push(0,y,0,.03,y,0,.02,y,.02);
      uv.push(0,0,1,0,1,1);
      stage.push(k,k,k);
      idx.push(start,start+1,start+2);
      if(fine){v.push(0,y,.02);uv.push(0,1);stage.push(k);idx.push(start,start+2,start+3);}
    }
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(v,3));
    g.setAttribute('uv',new Float32BufferAttribute(uv,2));
    g.setAttribute('_stage',new BufferAttribute(Uint8Array.from(stage),1));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const sequence=crown(sample(true),sample(false))!;
  expect(sequence).toHaveLength(25);
  for(let step=0;step<=24;step++){
    const g=sequence[step],p=g.attributes.position,f=g.index!.array;
    const count=new Uint8Array(25);
    for(let j=g.drawRange.start;j<Math.min(f.length,g.drawRange.start+g.drawRange.count);j+=3){
      count[Math.round(p.getY(f[j])*50)]++;
    }
    for(let k=1;k<=24;k++)expect(count[k]).toBe(k<=step?2:1);
    if(step>0&&step<24){
      expect(g.index).toBe(sequence[1].index);
      expect(p).toBe(sequence[1].attributes.position);
    }
    g.dispose();
  }
});
