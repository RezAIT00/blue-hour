import { DynamicDrawUsage, InstancedMesh, Matrix4, type BufferGeometry, type Material } from 'three';

/** Three keeps motion history by instance index. Retain the index until
 * the object leaves, even when something earlier in the row is collected.
 * Each part has a separate batch, so the same address owns its own slot
 * in the lantern, the shade, the tray and the remaining window parts. */
export class Slots {
  readonly node:InstancedMesh;
  private readonly at=new Map<number,number>();
  private readonly key:Float64Array;
  private readonly present:Uint8Array;
  private readonly matrix=new Matrix4();
  private dirty=false;
  private limit=0;
  constructor(name:string,geo:BufferGeometry,material:Material,private readonly decode:Matrix4,capacity:number) {
    // Hold one outgoing and one incoming set, including across a restart.
    this.key=new Float64Array(capacity*2).fill(-1);
    this.present=new Uint8Array(this.key.length);
    const node=this.node=new InstancedMesh(geo,material,this.key.length);
    node.name='objects.'+name;
    node.instanceMatrix.setUsage(DynamicDrawUsage);
    node.castShadow=node.receiveShadow=true;
    node.count=0;
  }
  put(matrix:Matrix4,key:number) {
    let slot=this.at.get(key);
    if(slot===undefined){
      slot=this.key.indexOf(-1);
      if(slot<0)throw Error(this.node.name+' instance capacity');
      this.key[slot]=key;
      this.at.set(key,slot);
    }
    this.present[slot]=1;
    this.limit=Math.max(this.limit,slot+1);
    const offset=slot*16,data=this.node.instanceMatrix.array;
    const next=this.matrix.multiplyMatrices(matrix,this.decode).elements;
    for(let i=0;i<16;i++)if(data[offset+i]!==Math.fround(next[i])){
      this.matrix.toArray(data,offset);
      this.dirty=true;
      break;
    }
  }
  finish(){
    const node=this.node;
    for(let i=0;i<node.count;i++)if(!this.present[i]&&this.key[i]!==-1){
      this.at.delete(this.key[i]);
      this.key[i]=-1;
      // Retain the translation. The collapsed triangles cover no pixels
      // and cannot drag the batch's bounds back to the origin.
      node.instanceMatrix.array.fill(0,i*16,i*16+12);
      this.dirty=true;
    }
    node.visible=this.limit!==0;
    if(node.visible && (this.dirty||node.count!==this.limit)){
      node.count=this.limit;
      if(this.dirty)node.instanceMatrix.needsUpdate=true;
      node.computeBoundingSphere();
    }else node.count=this.limit;
    this.present.fill(0,0,this.limit);
    this.limit=0;
    this.dirty=false;
  }
}

