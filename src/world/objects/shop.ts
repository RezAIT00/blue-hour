import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Float32BufferAttribute,
  type Group, Matrix4, PlaneGeometry, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameContext, HazardModel, HazardSpec, StreetPiece } from '../../contracts';
import { hanging } from './hanging';

// All steel on one moving part can use one draw, including the lettering and bolts.
export class Paint {
  readonly pieces: BufferGeometry[] = [];

  add(g: BufferGeometry, hex: number) {
    const c = new Color(hex);
    const mesh = g.index ? g.toNonIndexed() : g;
    const a = mesh.getAttribute('position');
    const color = new Float32Array(a.count*3);
    for (let i = 0; i < a.count; i++) c.toArray(color,i*3);
    mesh.setAttribute('color', new Float32BufferAttribute(color,3));
    this.pieces.push(mesh);
  }
  box(color: number,x: number,y: number,z: number,w: number,h: number,d: number,r = 0) {
    const g = r ? new RoundedBoxGeometry(w,h,d,1,r) : new BoxGeometry(w,h,d);
    this.add(g.translate(x,y,z),color);
  }
  end() {
    const geo = mergeGeometries(this.pieces);
    for (const g of this.pieces) g.dispose();
    return geo;
  }
}

const iron=0x343735, scale=0x202528, rust=0x734734, brass=0x96683d, pewter=0xa39a87;
const lacquer=0x184345, dark=0x0b292f, cream=0xffebbd, both=[-1,1];
const pi=Math.PI;
function round(radius:number,h:number,n=12) { return new CylinderGeometry(radius,radius,h,n); }
function pin(radius:number,d:number,n=12) { return round(radius,d,n).rotateX(pi/2); }
function cord(path:number[][],radius:number,n=12,sides=5) {
  return new TubeGeometry(new CatmullRomCurve3(path.map(v=>new Vector3(...v))),n,radius,sides);
}
function blade(){
  const p=new Paint();
  // The two returns roll around a hollow folded shell. The four cheeks
  // register against the load pins above the board, in local metres.
  p.box(iron,0,0,0,2.2,1.44,.143,.038);
  p.box(brass,0,0,0,2.165,1.397,.148,.021);
  p.box(lacquer,0,0,0,2.135,1.369,.152,.017);
  p.box(dark,0,0,0,2.055,1.274,.157,.014);
  for(const side of both){
    for(const s of both){
      const x=.81*s,face=.0805*side;
      p.box(iron,x,.72,face,.082,.223,.013,.005);
      p.add(cord([[x,.737,face],[x,.786,face],[x,.802,face*.86],[x,.823,face*.26],[x,.861,face*.26]],.019,8,7),iron);
      for(const y of [.629,.714]){
        p.add(pin(.022,.017,7).translate(x,y,face*1.12),brass);
        p.add(pin(.012,.02,6).translate(x,y,face*1.13),pewter);
      }
      for(const y of [-.567,.567]) {
        const x=.948*s;
        p.add(pin(.023,.021).translate(x,y,face),brass);
        p.add(pin(.013,.023,7).translate(x,y,face),pewter);
        p.add(new BoxGeometry(.024,.003,.004).rotateZ(y*5+x).translate(x,y,.091*side),scale);
      }
    }
    const x=.81*side;
    p.add(new TorusGeometry(.062,.016,7,20).rotateY(pi/2).translate(x,.884,0),iron);
    for(const s of both)p.add(round(.067,.019,16).rotateZ(pi/2).translate(x+s*.034,.884,0),brass);
    // Letter the upper floors LOFTS. Cut a small ochre shadow under the
    // ivory face. Roll the O and the two turns of the S from flat strip.
    for(const shadow of [true,false]){
      const z=(shadow?.082:.089)*side,ink=shadow?brass:cream;
      const across=(x:number)=>(x*.79-.179+(shadow?.012:0))*side;
      const bar=(x:number,y:number,w:number,h:number)=>
        p.box(ink,across(x),y-(shadow?.015:0),z,w*.79,h,.009);
      bar(-.796,.026,.089,.572);bar(-.671,-.25,.338,.092);
      bar(-.796,.285,.178,.055);bar(-.526,-.192,.044,.122);
      const loop=new TorusGeometry(.169,.048,6,28);
      const a=loop.getAttribute('position');
      for(let i=0;i<a.count;i++) {
        const u=a.getX(i),v=a.getY(i);
        a.setXYZ(i,u*.79+across(-.198),v*1.45-(shadow?.012:0),a.getZ(i)*.14+z);
      }
      loop.computeVertexNormals();
      p.add(loop,ink);
      bar(.132,0,.089,.598);bar(.254,.258,.332,.085);
      bar(.24,.02,.22,.08);bar(.132,-.274,.179,.055);
      bar(.703,0,.085,.598);bar(.703,.257,.382,.09);bar(.703,-.274,.182,.055);
      const stroke=[[.854,.193],[.806,.254],[.687,.247],[.616,.135],
        [.656,.042],[.798,-.036],[.872,-.13],[.815,-.238],[.682,-.252],[.61,-.192]];
      p.add(cord(stroke.map(([x,y])=>[(x+(shadow?.012:0))*side,y-(shadow?.015:0),0]),
        .041,22,5).scale(1,1,.14).translate(0,0,z),ink);
      for(const y of [-.436,.451])p.box(ink,0,y,z,1.792,.014,.009);
    }
    for(let j=0;j<3;j++){
      const x=.094*(j-1),r=j===1?.037:.021;
      p.add(new BoxGeometry(r,r,.009).rotateZ(pi*.25).translate(x,.536,.083*side),brass);
    }
    // Water drags dirt from the crimp and the corners where hands lift it.
    for(let j=1;j<19;j++){
      const x=.982*Math.sin(16.462*j),h=.004+.026*Math.sin(77*j)**4;
      p.box(j%2?rust:iron,x,-.68+h*.33,.0776*side,.023*Math.sin(12*j)**2+.003,h,.003);
    }
  }
  return p.end();
}
function band() {
  const p=new Paint();
  // Two shielded glass tubes in the top and bottom channels.
  for(const s of both)for(const face of both)
    p.add(round(.013,2.073,8).rotateZ(pi/2).translate(0,s*.661,face*.077),0xffffff);
  return p.end();
}
function beam(shoe:boolean) {
  const p=new Paint();
  if(shoe){
    p.box(iron,.5,0,0,1,.136,.24,.008);
    for(const s of both){
      p.box(rust,.5,.058,s*.093,.93,.041,.021);
      for(const at of [.142,.858]){
        p.add(round(.029,.019,12).translate(at,.071,s*.069),brass);
        p.add(round(.021,.038,6).translate(at,.079,s*.069),pewter);
      }
    }
    return p.end();
  }
  p.box(iron,.5,0,0,1,.121,.056,.004);
  for(const s of both){
    p.box(iron,.5,.063*s,0,1,.025,.145,.004);
    p.box(pewter,.5,.073*s,0,1,.003,.145);
    p.box(rust,.926,.045*s,0,.143,.022,.159);
    for(let j=0;j<8;j++)
      p.add(pin(.015,.014,7).scale(.15,1,1).translate(.073+.121*j,0,.033*s),j%3?brass:pewter);
    p.box(iron,.965,0,s*.06,.06,.157,.021);
  }
  for(const x of [.003,.26,.707,.892,.979]) {
    p.box(iron,x,0,0,.011,.171,.16,.006);
    p.box(brass,x+.004,0,0,.002,.177,.168);
  }
  // Wall end and a drip loop in the conduit that runs along the upper flange.
  p.add(cord([[.038,.078,0],[.25,.09,0],[.73,.087,0],[.95,.101,0],[.976,.079,0],[.998,.10,0]],.009,22),scale);
  return p.end();
}

const stripes=11, pitch=2.8/stripes;
function rag(j:number,v:number,z:number) {
  const wave=Math.sin(Math.PI*v);
  const scallop=.034*Math.abs(wave);
  // The seam holds. Missing triangles are toward the free part of each strip.
  const tear=j===1?.123*Math.max(0,1-3.8*Math.abs(v-.33))
    : j===4?.202*Math.max(0,1-1.69*Math.abs(v-.59))
    : j===8?.136*Math.max(0,1-2.81*Math.abs(v-.53))
    : j===9?.174*Math.max(0,1-4.6*Math.abs(v-.19)):0;
  return -.242-scallop+tear+.007*Math.sin(13*z);
}
function cloth(part:'fly'|'hem'|'canopy',trim=false) {
  const p=new Paint(),hem=part==='hem',fly=part==='fly';
  const length=fly?2.14:1;
  const at=(j:number,u:number,v:number,side:number)=>{
    const z=(j+v-stripes*.5)*pitch;
    const fold=Math.sin(4.32*z)+.6*Math.sin(16.9*z+.36);
    const seam=Math.sin(pi*v);
    if(hem) {
      const low=rag(j,v,z);
      const y=trim?low+.007+.015*u:low*(1-u);
      const wind=y/-.24;
      return [.025*fold*wind+.014*seam+side*(trim?.008:.004),
        y,z+.004*wind*Math.sin(5*z)];
    }
    const deflect=Math.sin(u*pi);
    return [(fly?-u:u)*length,-.012-.032*deflect+.009*seam-.009*fold*deflect+side*.006,z];
  };
  for(let j=0;j<stripes;j++){
    const c=j%2?[0xe9daba,0xefdbaf,0xddcca8][j%3]:[0x892e22,0x952d1d,0xa64332][j%3];
    for(const s of both) {
      const w=trim?1:hem?5:8,h=hem?12:5;
      const g=new PlaneGeometry(1,1,w,h);
      const a=g.getAttribute('position'),uv=g.getAttribute('uv');
      for(let i=0;i<a.count;i++){
        const u=uv.getX(i),v=uv.getY(i);
        // X by Z points down for the fixed part, Y by Z points
        // towards the wall for the swinging skirt.
        const [x,y,z]=at(j,(!fly&& !hem?-1:1)===s?u:1-u,v,s);
        a.setXYZ(i,x,y,z);
      }
      g.computeVertexNormals();
      p.add(g,trim?cream:c);
    }
    if(trim)continue;
    if(hem){
      const edge=Array.from({length:13},(_,i)=>at(j,0,i/12,0));
      p.add(cord(edge,.0037,15,4),j%2?pewter:rust);
      // Light catches the tangles at the broken ends.
      if([1,4,8,9].includes(j)){
        for(let k=0;k<8;k++){
          const v=.12+.101*k, [x,y,z]=at(j,0,v,0);
          p.add(cord([[x,y,z],[x+.007,y-.012,z+.004],
            [x+.017,y-.033-.02*Math.sin(k),z-.013*Math.cos(j+k)]],.0017,3,3),k%3?c:cream);
        }
      }
    }else{
      if(j%2===0)p.add(cord(Array.from({length:9},(_,i)=>at(j,i/8,.034,1)),.0038,9,4),0xb78c5c);
      if(j===0||j===stripes-1){
        const z=(j?1:-1)*1.372;
        p.box(iron,fly?-1.07:.5,-.042,z,length,.033,.046,.006);
        for(const u of [.018,.982]){
          const x=(fly?-u:u)*length;
          p.add(pin(.043,.064,12).translate(x,-.043,z),iron);
          p.add(pin(.023,.092,8).translate(x,-.043,z),brass);
          p.add(pin(.016,.101,6).translate(x,-.043,z),pewter);
        }
      }
    }
  }
  if(fly){
    for(const x of [-2.107,-.018]){
      p.add(pin(.039,2.84,16).translate(x,-.013,0),pewter);
      for(const z of [-1.404,-1.029,.98,1.404])
        p.add(pin(.047,.023).translate(x,-.013,z),iron);
    }
  }else if(!hem){
    // The cantilever enters two heavy cleats on the wall. Leave only
    // the full section of the pipe at the outboard hinge.
    p.add(pin(.048,2.828,16).translate(.979,0,0),iron);
    for(const s of both){
      p.box(iron,.989,0,s*1.298,.038,.276,.146,.006);
      for(const y of [.083,-.083])
        p.add(round(.018,.016,6).rotateZ(pi/2).translate(.967,y,s*1.298),pewter);
    }
  }
  return p.end();
}

export type Register<T> = (name:string, geometry:BufferGeometry, material:ReturnType<GameContext['materials']['get']>, decode:Matrix4, count:number) => T;
interface Rig { piece:StreetPiece; group:Group; model:HazardModel; h:HazardSpec; start:Matrix4; pose:Matrix4[] }

export function shops<T>(ctx: GameContext, register: Register<T>, put: (batch:T, matrix:Matrix4, key:number) => void) {
  const ids = new Map(hanging.map(m => [m.kind,m]));
  const live:Rig[] = [];
  const metal = ctx.materials.get({ key:'objects.receiver',id:'castIron',instanced:true,params:{color:0xffffff,metalness:.29,roughness:.33,wet:.34,chips:.12,dirt:.33} });
  const lit = ctx.materials.get({ key:'objects.sign.trim',id:'emitter',instanced:true,params:{color:0xffce82,nits:117,always:1} });
  const canvas = ctx.materials.get({ key:'objects.shade',id:'canvas',instanced:true,params:{color:0xffffff,wet:0} });
  const parts = new Map<string,T>();
  const make = (name:string,g:BufferGeometry,m=metal) => {
    const batch = register(name,g,m,new Matrix4(),32);
    parts.set(name,batch);
    return batch;
  };
  make('blade',blade());
  make('arm',beam(false));
  make('shoe',beam(true));
  const border = make('border',band(),lit);
  for (const part of ['fly','hem','canopy'] as const) make(part,cloth(part),canvas);
  // The shop light catches a warm piping sewn along the torn lower edge.
  const edge = make('piping',cloth('hem',true),lit);
  const m = new Matrix4(), local = new Matrix4();

  return {
    prepare(piece:StreetPiece,group:Group) {
      for (const h of piece.hazards) {
        const model = ids.get(h.kind);
        if (!model) continue;
        const y = ctx.street.roadHeight(h.at)-piece.entry.elements[13];
        const start = new Matrix4().makeTranslation(h.x,y,piece.startDistance-h.at);
        live.push({ piece, group, h, model, start, pose: model.parts.map(() => new Matrix4()) });
      }
    },
    release(id:number) {
      for (let i = live.length-1; i >= 0; i--) if (live[i].piece.id === id) live.splice(i,1);
    },
    render(t:number) {
      for (let i = 0; i < live.length; i++) {
        const { piece, group, h, model, pose, start } = live[i];
        local.multiplyMatrices(group.parent?.matrix ?? piece.entry,start);
        if (Math.abs(local.elements[14]-ctx.camera.position.z) > 155) continue;
        model.pose(h,t,pose);
        for (let j = 0; j < pose.length; j++) {
          m.multiplyMatrices(local,pose[j]);
          put(parts.get(model.parts[j])!,m,h.id);
          if (model.kind === 'hangingSign' && j === 0) put(border,m,h.id);
          if (model.kind === 'awning' && j === 1) put(edge,m,h.id);
        }
      }
    },
  };
}
