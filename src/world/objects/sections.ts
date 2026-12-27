import {
  BufferAttribute,BufferGeometry,InterleavedBuffer,InterleavedBufferAttribute,Matrix4,Vector3,
} from 'three';

export interface Part { geo:BufferGeometry; matrix:Matrix4 }

// Keep the same GPU layout as the quantized GLBs at every distance.
// A three-component normalized 8/16-bit vertex needs four-component stride.
function triples(array:Int16Array | Int8Array | Uint8Array) {
  return new InterleavedBufferAttribute(new InterleavedBuffer(array,4),3,0,true);
}
const bounded=(x:number)=>Math.max(-1,Math.min(1,x));
export function decodePosition(geo:BufferGeometry,matrix:Matrix4){
  const p=geo.getAttribute('position'),xyz=triples(new Int16Array(p.count*4));
  const v=new Vector3();
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i).applyMatrix4(matrix);
    xyz.setXYZ(i,bounded(v.x),bounded(v.y),bounded(v.z));
  }
  geo.setAttribute('position',xyz);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

/** All matrices here are rotations and uniform scales. A far section or
 * a tree in transition has one packed vertex buffer per attribute. */
function together(parts:Part[]) {
  let count=0,faces=0;
  for(const {geo} of parts){
    count+=geo.getAttribute('position').count;
    faces+=geo.index!.count;
  }
  const result=new BufferGeometry(),v=new Vector3();
  const p=triples(new Int16Array(4*count)),n=triples(new Int8Array(4*count)),c=triples(new Uint8Array(4*count));
  const t=new BufferAttribute(new Int8Array(4*count),4,true);
  const uv=new BufferAttribute(new Uint16Array(2*count),2,true);
  const index=count<65535?new Uint16Array(faces):new Uint32Array(faces);
  let start=0,write=0;
  for(const {geo,matrix} of parts){
    const a=geo.attributes;
    for(let i=0;i<a.position.count;i++) {
      const j=i+start;
      v.fromBufferAttribute(a.position,i).applyMatrix4(matrix);
      p.setXYZ(j,bounded(v.x),bounded(v.y),bounded(v.z));
      v.fromBufferAttribute(a.normal,i).transformDirection(matrix);
      n.setXYZ(j,v.x,v.y,v.z);
      if(a.tangent){
        v.fromBufferAttribute(a.tangent,i).transformDirection(matrix);
        t.setXYZW(j,v.x,v.y,v.z,a.tangent.getW(i));
      }else t.setXYZW(j,1,0,0,1);
      uv.setXY(j,a.uv.getX(i),a.uv.getY(i));
      if(a.color)c.setXYZ(j,a.color.getX(i),a.color.getY(i),a.color.getZ(i));
      else c.setXYZ(j,1,1,1);
    }
    const source=geo.index!.array;
    for(let i=0;i<source.length;i++)index[write++]=source[i]+start;
    start+=a.position.count;
  }
  result.setAttribute('position',p);
  result.setAttribute('normal',n);
  result.setAttribute('tangent',t);
  result.setAttribute('uv',uv);
  result.setAttribute('color',c);
  result.setIndex(new BufferAttribute(index,1));
  result.computeBoundingBox();
  result.computeBoundingSphere();
  return result;
}

/** A short part of distant pavement. Its origin is the middle of that
 * section. One signed unit is 16 m, about half a millimetre per step. */
export function section(parts:Part[],centre:number){
  const decode=new Matrix4().makeScale(16,16,16).setPosition(0,1,-centre);
  const inverse=decode.clone().invert();
  for(const part of parts)part.matrix.premultiply(inverse);
  return {geometry:together(parts),decode};
}

/** Each visible copy needs its own drawRange. Three keys vertex and
 * index buffers by attribute, so these views share the GPU allocations.
 * All views live together until the objects module is disposed. */
export function drawView(source:BufferGeometry) {
  const view=new BufferGeometry();
  view.attributes=source.attributes;
  view.index=source.index;
  view.boundingBox=source.boundingBox;
  view.boundingSphere=source.boundingSphere;
  return view;
}

// Dither by blade in object space. A cluster keeps its points even as
// individual blades exchange their curves for triangles. Neighbouring
// frames reuse attributes and indices. Only the subrange drawn changes.
export function crown(near:BufferGeometry,far:BufferGeometry):BufferGeometry[]|undefined{
  if(!near.getAttribute('_stage')||!far.getAttribute('_stage'))return;
  const matrix=new Matrix4();
  const joined=together([{geo:near,matrix},{geo:far,matrix}]);
  const data=joined.index!.array,ends:number[][]=[];
  let write=0,base=0;
  for(const geo of [near,far]){
    const stage=geo.getAttribute('_stage'),src=geo.index!.array;
    const offset=new Uint32Array(25);
    for(let i=0;i<src.length;i+=3)offset[stage.getX(src[i])]+=3;
    const start:number[]=[0];
    for(let k=24;k>=1;k--){
      const points=offset[k];
      start[k]=write;
      offset[k]=write;
      write+=points;
    }
    start[0]=write;
    ends.push(start);
    for(let i=0;i<src.length;i+=3){
      const k=stage.getX(src[i]);
      let at=offset[k];
      data[at++]=base+src[i];
      data[at++]=base+src[i+1];
      data[at++]=base+src[i+2];
      offset[k]=at;
    }
    base+=geo.attributes.position.count;
  }
  const levels=[far];
  for(let step=1;step<24;step++){
    const g=step===1?joined:drawView(joined);
    g.userData['coarse']=far;
    g.setDrawRange(ends[0][step],ends[1][step]-ends[0][step]);
    levels.push(g);
  }
  levels.push(near);
  return levels;
}
