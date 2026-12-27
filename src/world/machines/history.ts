import { DynamicDrawUsage, InstancedBufferAttribute, type Matrix4 } from 'three';

// Compare at the precision of the GPU stream. A rebase can otherwise upload
// an entire static block for a rounding difference in the double-precision pose.
function write(data:ArrayLike<number>,offset:number,m:Matrix4) {
  const elements=m.elements;
  for(let i=0;i<16;i++){
    if(data[offset+i]!==Math.fround(elements[i]!)) {
      m.toArray(data as Float32Array,offset);
      return true;
    }
  }
  return false;
}

// Three copies current matrices and their version to a companion after drawing.
// A compacted slot can have another owner in the next picture. Supply that
// part's previous pose, including its new mesh's dequantising transform.
export class TransformStream extends InstancedBufferAttribute {
  previous?: InstancedBufferAttribute;
  changed=false;
  private jump=false;
  private moved=false;
  private lastUpload=-1;

  constructor(count:number,private readonly fixed=false) {
    super(new Float32Array(count*16),16);
    this.setUsage(DynamicDrawUsage);
  }
  setSlot(slot:number, matrix:Matrix4) {
    if(write(this.array,slot*16,matrix))this.changed=true;
  }
  setPrior(slot:number,matrix:Matrix4) {
    if(!this.fixed && this.previous && write(this.previous.array,slot*16,matrix))this.jump=true;
  }
  publish() {
    if(this.changed)this.needsUpdate=true;
    if(this.previous) {
      if(this.fixed) this.previous.version=this.version;
      else if(this.changed||this.jump||this.moved) {
        // After a draw Three sets the companion's version back to the current
        // version. Several hidden ticks or stops can leave the GPU ahead of it.
        // Update only with a version newer than any previously submitted.
        this.previous.version=this.lastUpload=Math.max(this.lastUpload,this.previous.version)+1;
      }
    }
    this.moved=this.changed;
    this.changed=false;
    this.jump=false;
  }
  override clone() {
    // A parked vehicle never moves relative to its block. Both vertex
    // streams must see the same slots, even across culling and LOD changes.
    const copy=new InstancedBufferAttribute(this.fixed?this.array:new Float32Array(this.array),16);
    copy.setUsage(DynamicDrawUsage);
    copy.version=this.lastUpload=this.version;
    this.previous=copy;
    return copy;
  }
}
