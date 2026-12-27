// Author in metres, +Y up, +Z faces the viewer. Only this offline builder uses
// Three primitives. Every part of a design shares one indexed mesh in the game.
import {
  BufferGeometry, Float32BufferAttribute, BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry,
  LatheGeometry, TubeGeometry, CatmullRomCurve3, Euler, Quaternion, Matrix4, Vector2, Vector3, Color,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const pi=Math.PI, tau=2*pi, both=[-1,1];
export const steel=[0,0xdde0dd], pewter=[0,0xb0ae9e], zinc=[1,0xbcbdb8], chrome=[1,0xe2ded0],
  tyre=[2,0x29292a], hose=[2,0x353331], black=[3,0x242629], red=[3,0xaa3824], cream=[3,0xf5e4bf],
  sack=[4,0x333338], pine=[5,0xd8aa6b], cedar=[5,0x865035], fibre=[6,0xc98f59], carton=[6,0xad7c51],
  straw=[7,0xd2a56c], canvas=[8,0xeee9d3], brass=[9,0xf0c05c], bronze=[9,0x92734a], bark=[10,0x605a50,1,undefined,(x,y,z)=>{
    const grain=Math.sin(56*x-32*z+3*y)*Math.cos(6.8*y+19*z);
    return .89+.19*grain+.12*Math.sin(107*z+58*x+4*y)-.17*Math.max(0,1-1.74*y);
  }],
  peel=[11,0xff8d24], leaf=[12,0x537936], tape=[13,0xdfb986], white=[13,0xfaf9ef], tar=[14,0x55483a],
  ink=[15,0xf3ece0], rust=[14,0x9f5230];
const v=p=>new Vector3(...p);
const zero=[0,0,0], unit=[1,1,1], up=new Vector3(0,1,0);
function transform(p,r,s) {
  const q=r instanceof Quaternion?r:new Quaternion().setFromEuler(new Euler(...r));
  return new Matrix4().compose(v(p),q,v(s));
}
export function model(fine,initial=1803) {
  let seed=initial, matrix=new Matrix4();
  const pos=[],normal=[],uv=[],color=[],indices=[],stages=[];
  let phased=false;
  const rand=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  function group(p,r,build,s=unit) {
    const before=matrix;
    matrix=matrix.clone().multiply(transform(p,r,s));
    build();
    matrix=before;
  }
  function add(g,[tile,hex,shade=1,crop,weather],p=zero,r=zero,s=unit,span=unit) {
    if(!g.index)g=mergeVertices(g,1e-6);
    g.applyMatrix4(matrix.clone().multiply(transform(p,r,s)));
    const tint=new Color(hex).multiplyScalar(shade), base=pos.length/3;
    const {position:a,normal:n,uv:t}=g.attributes;
    if(g.userData.stage!==undefined)phased=true;
    // Texture pages sample from 12 pixels inside their borders. Narrow bands
    // are cut from the same grain as broad faces, with a stable phase per part.
    const su=Math.max(.045,Math.min(1,span[0]*4.1)),sv=Math.max(.045,Math.min(1,span[1]*4.1));
    const u0=tile%4+.026+(1-su)*.94*rand(), v0=Math.floor(tile/4)+.026+(1-sv)*.94*rand();
    // Optional printer's rectangle measured from the upper left of this tile.
    // Leave the upper strip for plain zinc and unprinted plastic.
    const strip=tile===1||tile===13||tile===14;
    for(let i=0;i<a.count;i++) {
      const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
      pos.push(x,y,z);
      stages.push(g.userData.stage??12);
      normal.push(n.getX(i),n.getY(i),n.getZ(i));
      const a0=u0+t.getX(i)*su*.948,b0=v0+(1-t.getY(i))*sv*.948;
      if(crop){
        const along=crop[4]?t.getY(i):t.getX(i),across=crop[4]?t.getX(i):1-t.getY(i);
        uv.push((tile%4+(crop[0]+along*crop[2])/512)/4,
          (Math.floor(tile/4)+(crop[1]+across*crop[3])/512)/4);
      }
      else if(tile===3)uv.push(a0/4,b0*344/2048);
      else uv.push(a0/4,strip?(Math.floor(b0)+(b0%1)*(tile===14?32:116)/512)/4:b0/4);
      const damp=1-.57*Math.max(0,1-y/.07)*(.82+.18*Math.sin(42*x+65*z));
      const k=weather?damp*weather(x,y,z):damp;
      color.push(tint.r*k,tint.g*k,tint.b*k);
    }
    for(const k of g.index.array)indices.push(k+base);
  }
  function box(c,p,size,radius=0,r=zero,segments=1) {
    const [w,h,d]=size;
    const g=radius&&fine?new RoundedBoxGeometry(w,h,d,segments,radius):new BoxGeometry(w,h,d);
    add(g,c,p,r,unit,[Math.max(w,d),Math.max(h,Math.min(w,d))]);
  }
  function rod(c,a,b,r,n=10,top=r,open=false) {
    const axis=v(b).sub(v(a)),h=axis.length(), q=new Quaternion().setFromUnitVectors(up,axis.normalize());
    const g=new CylinderGeometry(top,r,h,n,1,open);
    add(g,c,v(a).lerp(v(b),.5).toArray(),q,unit,[Math.max(r,top)*tau,h]);
  }
  function turn(c,p,profile,n=24,r=zero) {
    const g=new LatheGeometry(profile.map(([radius,y])=>new Vector2(radius,y)),n);
    // Sample by the distance walked over the section. Uniform UV steps put
    // the same number of scratches on a tall side and on a 1 mm lip.
    const walked=[0];
    for(let i=1;i<profile.length;i++)walked.push(walked[i-1]+Math.hypot(
      profile[i][0]-profile[i-1][0],profile[i][1]-profile[i-1][1]));
    const uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setY(i,walked[i%profile.length]/walked.at(-1));
    const wide=Math.max(...profile.map(a=>a[0]))*tau,high=profile.map(a=>a[1]);
    add(g,c,p,r,unit,[wide,Math.max(...high)-Math.min(...high)]);
  }
  function ball(c,p,axes,seg=10,rows=6,r=zero) {
    add(new SphereGeometry(1,seg,rows),c,p,r,axes,[axes[0]*tau,axes[1]*pi]);
  }
  function hoop(c,p,major,minor,r=zero,n=24,m=6,s=unit,arc=tau) {
    add(new TorusGeometry(major,minor,m,n,arc),c,p,r,s,[major*arc,minor*tau]);
  }
  function tube(c,points,radius,n=12,m=6,loop=false) {
    const path=new CatmullRomCurve3(points.map(v),loop);
    add(new TubeGeometry(path,n,radius,m,loop),c,zero,zero,unit,[path.getLength(),radius*tau]);
  }
  // Parametric surface with optional reverse side. u cross v is outward.
  function sheet(c,w,h,sample,double=false,span=unit) {
    for(let side=0;side<=(double?1:0);side++) {
      const a=[],u=[],f=[];
      for(let j=0;j<=h;j++)for(let i=0;i<=w;i++) {
        const x=i/w,y=j/h;
        a.push(...sample(x,y));
        u.push(x,y);
        if(i && j) {
          const d=j*(w+1)+i,b=d-w-1;
          if(side)f.push(b-1,d,b,b-1,d-1,d);
          else f.push(b-1,b,d,b-1,d,d-1);
        }
      }
      const g=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(a,3)).setAttribute('uv',new Float32BufferAttribute(u,2));
      g.setIndex(f); g.computeVertexNormals();
      add(g,c,zero,zero,unit,span);
    }
  }
  function finish() {
    const g=new BufferGeometry();
    g.setIndex(indices);
    if(phased)g.userData.stages=Uint8Array.from(stages);
    for(const [name,values,width] of [['position',pos,3],['color',color,3],['normal',normal,3],['uv',uv,2]]) {
      if(values.some(x=>!Number.isFinite(x)))throw Error('Invalid '+name);
      g.setAttribute(name,new Float32BufferAttribute(values,width));
    }
    g.computeTangents();
    const t=g.attributes.tangent,n=g.attributes.normal, normalAt=new Vector3(),axis=new Vector3();
    for(let i=0;i<t.count;i++) {
      if(n.getX(i)**2+n.getY(i)**2+n.getZ(i)**2<.5)n.setXYZ(i,0,1,0);
      if(!(t.getX(i)**2+t.getY(i)**2+t.getZ(i)**2>.5)) {
        normalAt.fromBufferAttribute(n,i);
        axis.set(0,0,1);
        if(Math.abs(normalAt.z)>.96)axis.set(1,0,0);
        axis.cross(normalAt).normalize();
        t.setXYZW(i,axis.x,axis.y,axis.z,1);
      }
    }
    g.computeBoundingBox();
    return g;
  }
  return {box,rod,ball,tube,turn,sheet,hoop,group,add,rand,fine,finish};
}
