import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Node, NodeMaterial } from 'three/webgpu';
import { attribute, float, mix, texture, varying, vec3 } from 'three/tsl';

// Four rows for parked vehicles, then the crossing car and the box lorry.
// A stencil drawn here in millimetres. No font file or platform text metrics.
const copies=['KTR427','HBV193','8LN552','RMC684','TJH805','VNK236'];
// Deal the least recently seen row, skipping the previous car on this curb.
// The layout author orders each block from its entrance to its exit.
export function numberBays<T extends {body:string;block:string;x:number;at:number}>(places:T[]){
  const rows=new Map<T,number>(),curbs=new Map<number,number>();
  let block='',last:number[]=[];
  for(const p of places){
    if(p.body==='covered')continue;
    if(p.block!==block){
      block=p.block;
      curbs.clear();
      last=[-4,-3,-2,-1];
    }
    let row=0;
    const neighbour=curbs.get(Math.sign(p.x));
    for(let i=0;i<last.length;i++)if(i!==neighbour&&(row===neighbour||last[i]<last[row]))row=i;
    last[row]=p.at;
    curbs.set(Math.sign(p.x),row);
    rows.set(p,row);
  }
  return rows;
}

const letters:Record<string,string>={
  K:'M2 -4.5V74.5 M32 -2L2 41 M13 26L33 73',
  T:'M-2 0H34 M16 0V74.5',
  R:'M2 74.5V0H19Q31 0 31 13V22Q31 34 19 34H2 M15 34L33 73',
  H:'M2 -4.5V74.5 M30 -4.5V74.5 M2 34H30',
  B:'M2 34V0H18Q30 0 30 13V21Q30 34 18 34H2V70H18Q31 70 31 57V48Q31 34 18 34',
  V:'M0 -4L15 70H17L32 -4',
  L:'M3 -4.5V70H34',
  N:'M2 74.5V0H3L29 70H30V-4.5',
  M:'M0 74.5V0H1L16 43L31 0H32V74.5',
  C:'M31 19V14Q31 0 17 0H15Q1 0 1 14V56Q1 70 15 70H17Q31 70 31 56V50',
  J:'M9 0H30V56Q30 70 16 70Q2 70 2 56V50',
  0:'M1 15Q1 0 16 0Q31 0 31 15V55Q31 70 16 70Q1 70 1 55Z',
  1:'M4 13L18 0H20V70 M5 70H33',
  2:'M1 18V14Q1 0 16 0Q31 0 31 14Q31 23 25 31L1 65V70H32',
  3:'M0 0H30V4L11 32H16Q31 32 31 47V56Q31 70 16 70Q1 70 1 56',
  4:'M25 74.5V0H23L0 45V49H36',
  5:'M31 0H3L2 32Q8 28 16 28Q31 28 31 43V55Q31 70 16 70Q1 70 1 56',
  6:'M30 12Q29 0 16 0Q1 0 1 15V55Q1 70 16 70Q31 70 31 55V45Q31 31 17 31Q8 31 1 37',
  7:'M0 0H32V4L7 73.5',
  8:'M16 34Q2 34 2 21V13Q2 0 16 0Q30 0 30 13V21Q30 34 16 34Q1 34 1 48V56Q1 70 16 70Q31 70 31 56V48Q31 34 16 34Z',
  9:'M2 56Q2 70 16 70Q31 70 31 55V15Q31 0 16 0Q1 0 1 15V24Q1 39 15 39Q24 39 31 33'
};

export function plateSheet(){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=256*copies.length;
  const g=canvas.getContext('2d')!;
  let state=839;
  const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  for(let j=0;j<copies.length;j++){
    g.setTransform(1.6,0,0,1.6,256,128+256*j);
    const base=g.createLinearGradient(0,-67,0,67);
    base.addColorStop(0,'#bdb9a8');base.addColorStop(.15,'#e6e2cf');
    base.addColorStop(.8,'#d8d4c2');base.addColorStop(1,'#b6ad97');
    g.fillStyle=base;g.fillRect(-160,-80,320,160);
    g.fillStyle=j%2?'#43595a':'#3a4f60';
    g.fillRect(-153,-64,306,5);
    g.lineJoin='round';
    for(let i=0;i<6;i++){
      g.save();
      g.translate((i-2.5)*46+(i<3?-7:7),-32);
      g.scale(.95,1);
      g.translate(-16,0);
      const path=new Path2D(letters[copies[j][i]]);
      // A fine return on the lower edge of the raised strokes.
      g.translate(0,1.5);g.strokeStyle='#847f70';g.lineWidth=10;g.stroke(path);
      g.translate(0,-1.5);g.strokeStyle='#182934';g.lineWidth=9.5;g.stroke(path);
      g.restore();
    }
    // Salt below the stamped lip, sparse small beads catching the sky.
    for(let k=0;k<410;k++){
      const x=random()*302-151,y=67-122*random()**4;
      g.fillStyle='rgba(77,60,40,.24)';g.beginPath();
      g.arc(x,y,.18+random()**3*1.26,0,Math.PI*2);g.fill();
    }
    for(let k=0;k<89;k++){
      const x=random()*300-150,y=random()*124-62,r=.45+random()**3*1.56;
      g.fillStyle='rgba(27,37,40,.32)';g.beginPath();
      g.ellipse(x,y,r,r*1.34,0,0,Math.PI*2);g.fill();
      g.fillStyle='rgba(233,246,255,.79)';g.beginPath();
      g.arc(x-r*.12,y-r*.49,r*.63,0,Math.PI*2);g.fill();
    }
  }
  const sheet=new CanvasTexture(canvas);
  sheet.colorSpace=SRGBColorSpace;
  sheet.name='machines.plates';
  sheet.flipY=false;
  sheet.anisotropy=4;
  return sheet;
}

// art/machines/stamp.mjs reserves blue=1, green=0 in two existing draws.
// Decode the corners before interpolation. The facing direction and UVs
// move with the metal, including the open rear door of the delivery van.
export function printPlates(material:NodeMaterial,sheet:CanvasTexture,parked:boolean){
  const c=attribute('color','vec3'), bits=c.r.mul(8).floor();
  const u=bits.mod(2),v=bits.div(2).floor().mod(2);
  const row=parked?attribute('registration','vec4').x:bits.div(4).floor().add(4);
  const onPlate=c.b.greaterThan(.999).and(c.g.lessThan(.002));
  const uv=varying(vec3(u.sub(.5).mul(306/320).add(.5),
    v.sub(.5).mul(134/160).add(.5).add(row).div(copies.length),1).mul(float(onPlate)));
  // Both kit solids return a linear vec3, already multiplied by the tint.
  const base=(material.colorNode??c) as Node<'vec3'>;
  material.vertexColors=false;
  material.colorNode=mix(base,texture(sheet,uv.xy).rgb,uv.z);
}
