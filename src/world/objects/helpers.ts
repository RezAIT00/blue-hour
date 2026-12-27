import { BoxGeometry, CatmullRomCurve3, CylinderGeometry, Matrix4, PlaneGeometry, RingGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import type { GameContext, HelperKind, StreetPiece } from '../../contracts';
import { Paint, type Register } from './shop';
import { spun } from './lantern';

const brass=0xbd9052,edge=0xd2b381,copper=0xba642d,steel=0xb2c3c8,gunmetal=0x485863,
  leather=0x844123,dark=0x211f22,ink=0x111316,green=0x235444,pale=0xe9dabc;
const pi=Math.PI, tau=pi*2, hook=.277, span=7.765;
function pipe(xyz:number[][],radius:number,n=14) {
  const curve=new CatmullRomCurve3(xyz.map(v=>new Vector3(...v)));
  return new TubeGeometry(curve,n,radius,7);
}
function disk(radius:number,z:number,depth:number,n=36) {
  return new CylinderGeometry(radius,radius,depth,n).rotateX(pi/2).translate(0,0,z);
}
function hoop(radius:number,tube:number,z:number,n=36) {
  return new TorusGeometry(radius,tube,6,n).translate(0,0,z);
}

// Wide bellows shutter with the exposure lever at the left and a knurled
// timing dial on top. The inner lips of the seven steel blades catch the sky.
function shutter(p:Paint) {
  p.box(dark,0,-.021,0,.514,.331,.157,.032);
  for(const s of [-1,1]) {
    p.box(gunmetal,0,s*.142-.021,0,.514,.045,.16,.01);
    p.box(steel,0,s*.164-.021,0,.494,.009,.142,.004);
    p.box(leather,s*.196,-.023,.082,.093,.218,.028,.013);
    for(const y of [-.143,.105]) p.add(disk(.008,.083,.008,10).translate(s*.222,y,0),brass);
  }
  p.add(disk(.185,.095,.058),brass);
  p.add(disk(.168,.124,.056),ink);
  p.add(hoop(.159,.011,.152),pale);
  p.add(disk(.128,.157,.019),gunmetal);
  p.add(hoop(.121,.007,.169),0xdce2e3);
  for(let j=0;j<32;j++) {
    const a=j*tau/32;
    p.add(disk(j%4===0?.005:.0026,.155,.004,6).translate(0,.142,0).rotateZ(a),pale);
  }
  for(let j=0;j<7;j++) {
    const a=j*tau/7;
    // Each blade laps its neighbour. Raise a bent, bright lip above a
    // darker face, with one pivot at the outside edge of the iris.
    const blade=new RingGeometry(.048,.107,5,4,a,tau/7-.021);
    const v=blade.getAttribute('position');
    for(let i=0;i<v.count;i++){
      const r=Math.hypot(v.getX(i),v.getY(i)), t=i%6/5;
      const theta=a+t*(tau/7-.021)+(r-.048)*9.8;
      v.setXYZ(i,r*Math.cos(theta),r*Math.sin(theta),.168+.004*t);
    }
    blade.computeVertexNormals();
    p.add(blade,[0x546677,0x8d9da3,0x62747d,0x49565c][j%4]);
    p.add(disk(.0055,.172,.005,10).translate(0,.103,0).rotateZ(a),brass);
  }
  p.add(disk(.054,.17,.006,7),ink);
  p.add(new CylinderGeometry(.054,.052,.036,28).translate(.17,.162,0),brass);
  for(let i=0;i<21;i++)p.add(new CylinderGeometry(.003,.003,.029,5)
    .translate(0,0,.053).rotateY(i*tau/21).translate(.17,.162,0),edge);
  p.box(steel,-.19,.166,0,.061,.048,.063,.007);
  p.add(new CylinderGeometry(.028,.027,.013,18).translate(-.19,.195,0),copper);
  p.add(pipe([[-.166,-.05,.105],[-.214,-.081,.101],[-.259,-.062,.092]],.01,8),brass);
  p.box(gunmetal,-.259,-.062,.092,.034,.039,.027,.008);
}

// The film hangs from a wire form. Keep each fold continuous through its tape.
function cloth(u:number,v:number) {
  const a=u*tau, fold=Math.sin(10*a+.34*v)+.53*Math.cos(7*a-1.19*v);
  const r=.192-.016*v+.012*fold*(1-.53*v);
  return [r*Math.sin(a),-.247+v*.264+(.008*fold+.012*Math.sin(a))*(1-v),
    (.098-.029*v+.019*fold*(1-.62*v))*Math.cos(a)+.008*Math.sin(v*6+a)];
}
function hood(u:number,v:number) {
  const angle=.85-.27*v+.15*Math.sin(v*pi),a=angle+u*(tau-2*angle);
  const width=.077*Math.sqrt(Math.max(.001,1-v**5))*(1-.18*(1-v)**7);
  return [width*Math.sin(a)-.014*v*v,.094+.121*v+.009*v*Math.cos(a),
    .007+width*1.18*Math.cos(a)-.027*v**3];
}
// Short sleeves hang clear of the skirt. A little more curl at the back
// lets the edge of one cuff show when the other is almost edge-on.
function sleeve(u:number,v:number,side:number){
  const t=u*tau, r=.042+.013*v+.0052*Math.cos(t*4-.5*v);
  const c=Math.sin(t)*r;
  return [side*(.241-.11*v+.016*Math.sin(v*Math.PI))+.9*c,
    -.149+v*.181+c*.43*side,.014+.011*side+.041*Math.sin(t+Math.PI/2)+.018*(1-v)];
}
function weave(shape:(u:number,v:number)=>number[],nx:number,ny:number) {
  const panel=new PlaneGeometry(1,1,nx,ny), vertices=panel.getAttribute('position'), uv=panel.getAttribute('uv');
  for(let i=0;i<vertices.count;i++){
    const [x,y,z]=shape(uv.getX(i),uv.getY(i));
    vertices.setXYZ(i,x,y,z);
  }
  panel.computeVertexNormals();
  return panel;
}
function shoulder(a:number,v:number) {
  const [x,y,z]=cloth(a,1),t=Math.sin(v*pi*.5);
  const [hx,hy,hz]=hood(a,0);
  return [x*(1-t)+hx*t,y*(1-v)+hy*v+.02*Math.sin(v*pi),z*(1-t)+hz*t];
}
export function rainFilm() {
  const film=new Paint();
  // Cut the transparent panels exactly to the opaque binding. A second
  // surface on the oilskin makes alternating bright triangles up close.
  for(const [a,b,n] of [[.022,.071,4],[.093,.1495,4],[.1985,.8015,42],
    [.8505,.907,4],[.929,.978,4]]) {
    film.add(weave((u,v)=>cloth(a+(b-a)*u,.145+v*.855),n,12),0xffffff);
  }
  film.add(weave((u,v)=>hood(.162+.676*u,v),24,9),0xffffff);
  for(const side of [-1,1]){
    const start=side>0?7:-1;
    film.add(weave((u,v)=>sleeve((start+u*12)/18,.247+.573*v,side),12,7),0xffffff);
    film.add(weave((u,v)=>sleeve(u,.168+.033*v,side),18,1),0xffffff);
  }
  return film.end();
}
function cape(p:Paint) {
  // The twisted neck and wire triangle are one silhouette. The sealed band
  // is two plies and catches sky even when one sees brick through the coat.
  const tape=0xdbe5d9, frost=0xfffcf0, seam=0x334b50, fold=0x1a2d37, card=0xefdeba;
  const hanger=[[-.008,.204,0],[-.027,.139,0],[-.119,.082,-.005],[-.192,.053,-.002],
    [-.186,.035,.002],[-.132,.033,.002],[.12,.036,.002],[.184,.036,.002],[.192,.053,-.002],
    [.128,.082,-.005],[.026,.139,0],[.003,.208,0]];
  p.add(pipe(hanger,.0034,35),steel);
  p.add(new TorusGeometry(.024,.004,6,23,pi*1.74).rotateZ(-1.54).translate(0,.253,0),brass);
  p.add(pipe([[.001,.229,0],[.003,.215,0],[-.002,.196,0],[-.001,.152,0]],.0037,8),brass);
  for(let k=0;k<4;k++)p.add(hoop(.006,.0018,0,8).rotateX(1.67).translate(0,.186+.004*k,0),steel);
  // A pressed return on the bottom, front facing and raglan shoulders.
  // A folded blue-grey rain facing backs the white welded tape. At a
  // distance the return of the hem remains visible over reflected windows.
  p.add(weave((u,v)=>cloth(u,v*.113),68,1),fold);
  p.add(weave((u,v)=>cloth(u,.113+v*.032),68,1),tape);
  // Cut the facing and its pale piping side by side from the same roll.
  // Superimposed panels fight for depth when the fold rolls in the light.
  for(const [a,w,tone] of [[-.022,.006,seam],[-.016,.012,frost],[-.004,.026,seam]])
    p.add(weave((u,v)=>cloth(a+w*u,.145+.855*v),w>.01?3:1,12),tone);
  p.add(pipe(Array.from({length:61},(_,i)=>cloth(i/60,.144)),.0029,60),frost);
  // Dark oilcloth covers the load-bearing yoke, with a strip of white
  // scrim turned up under the neck of the hood.
  // Brass fittings use front faces. Give this yoke a lining for views
  // up through the clear body and the open hood.
  for(const lining of [false,true]){
    p.add(weave((u,v)=>shoulder(lining?1-u:u,.64*v),42,4),lining?seam:fold);
    p.add(weave((u,v)=>shoulder(lining?1-u:u,.64+.36*v),42,2),tape);
  }
  for(const s of [0,1]){
    const sign=s*2-1;
    p.add(pipe(Array.from({length:12},(_,i)=>hood(s,i/11)),.0056,14),frost);
    p.add(weave((u,v)=>sleeve(u,v*.126,sign),18,1),fold);
    p.add(weave((u,v)=>sleeve(u,.126+v*.042,sign),18,1),tape);
    p.add(weave((u,v)=>sleeve(u,.201+.046*v,sign),18,1),frost);
    p.add(weave((u,v)=>sleeve(u,.82+.18*v,sign),18,2),tape);
    // Roll the tape over the outside of the sleeve. The doubled section
    // shows on the approach. The white strip faces the sky on the return.
    p.add(weave((u,v)=>sleeve(sign*3/18+(u-.5)*4/18,.247+.573*v,sign),4,7),fold);
    p.add(weave((u,v)=>sleeve(sign*6/18+(u-.5)*2/18,.247+.573*v,sign),2,7),frost);
    for(const lining of [false,true]){
      p.add(weave((u,v)=>hood(s*.925+(lining?1-u:u)*.075,v),3,9),tape);
      p.add(weave((u,v)=>hood((s?.838:.075)+(lining?1-u:u)*.087,v),3,9),lining?seam:fold);
    }
    p.add(pipe([[sign*.039,.087,.073],[sign*.031,.057,.096],[sign*.046,.023,.099],
      [sign*.043,-.012,.119]],.0023,10),frost);
    p.add(disk(.004,.12,.009,8).translate(.043*sign,-.013,0),seam);
    // Heat-welded tape beside the deepest folds.
    for(const a of [.082,.174])p.add(weave((u,v)=>cloth(.5+sign*(.5-a)+(a<.1?.022:.049)*(u-.5),.145+.855*v),2,12),a<.1?tape:seam);
  }
  for(let j=0;j<5;j++){
    const [,y,z]=cloth(0,.171+j*.186);
    p.add(disk(.0068,z+.001,.007,9).translate(0,y,0),seam);
    p.add(disk(.0042,z+.005,.003,8).translate(0,y,0),steel);
  }
  // The keeper's ticket, pinched at the punched corner, and short hand
  // strokes below the red rule. No typeface is needed on the parcel slip.
  p.add(pipe([[.003,.205,0],[.039,.154,.071],[.067,.098,.098],[.08,.068,.113]],.0018,10),pale);
  const ticket=(x:number,y:number,z:number,w:number,h:number,d:number,tone:number)=>{
    p.add(new BoxGeometry(w,h,d).translate(x,y,z).rotateZ(.231).translate(.108,.021,.12),tone);
  };
  ticket(0,0,0,.074,.123,.0017,card);
  ticket(0,.028,.001,.074,.013,.001,0x923122);
  ticket(-.024,.047,.001,.008,.008,.001,ink);
  for(let i=0;i<9;i++)ticket(-.027+.006*i,-.04,.001,.002+.001*(i%3),.018,.001,ink);
  for(const [x,y,w,h] of [[-.019,-.001,.004,.027],[-.019,.012,.012,.004],[-.019,-.015,.015,.004],
    [.009,.013,.021,.003],[.009,-.015,.021,.003],[.009,0,.019,.003],
    [0,0,.003,.027],[.018,0,.003,.027]])ticket(x,y,.001,w,h,.001,0x303945);
  for(let j=0;j<14;j++){
    const [x,y,z]=cloth(.262*Math.sin(j*8.94),.056+.82*Math.sin(2.2*j)**2);
    const r=.002+.002*Math.cos(5*j)**2;
    p.add(new SphereGeometry(r,6,4).scale(1,1.47,.89).translate(x,y,z),j%3?0xa7bcc0:frost);
  }
}

// A rewound solenoid on a split enamel bobbin. The last two loops come
// out as insulated tails that stay with the winding when it turns.
function spool(p:Paint) {
  p.add(new CylinderGeometry(.139,.139,.282,30),dark);
  for(let i=0;i<15;i++) {
    const h=(i-7)*.018;
    p.add(hoop(.154+.0017*Math.sin(i*4),.0097,0,25).rotateX(pi/2+.013).translate(0,h,0),
      [0xdc6822,0xe38236,0xc9531f,0xec8a4d][i%4]);
  }
  for(const s of [-1,1]) {
    p.add(new CylinderGeometry(.226,.226,.04,32).translate(0,s*.151,0),green);
    p.add(hoop(.222,.009,0).rotateX(pi/2).translate(0,s*.163,0),edge);
    p.add(new CylinderGeometry(.062,.062,.026,20).translate(0,s*.174,0),gunmetal);
    p.add(new CylinderGeometry(.039,.039,.007,20).translate(0,s*.189,0),ink);
    for(const j of [-1,1])p.add(new CylinderGeometry(.019,.019,.041,10).translate(j*.122,s*.152,.067),brass);
  }
  p.add(pipe([[-.055,.124,.144],[.107,.047,.139],[.134,-.072,.119],[.204,-.147,.105],
    [.248,-.178,.083],[.258,-.123,.065],[.231,-.107,.067]],.007,26),copper);
  p.add(pipe([[-.102,-.126,.126],[-.176,-.169,.096],[-.196,-.224,.021],
    [-.154,-.25,.026],[-.136,-.217,.029]],.009),dark);
  p.add(disk(.015,.033,.023,9).translate(-.136,-.217,0),edge);
  p.add(disk(.013,.067,.017,10).translate(.231,-.107,0),brass);
}

export function tool(kind:HelperKind) {
  const p=new Paint();
  ({longExposure:shutter,secondSkin:cape,coil:spool})[kind](p);
  if(kind!=='secondSkin'){
    // Short loop of leather folded back round the snap.
    for(const s of [-1,1]) {
      p.add(pipe([[s*.118,.127,0],[s*.116,.18,0],[s*.076,.221,0],[s*.014,.241,0]],
        .011,10),leather);
      p.add(disk(.011,.007,.01,10).translate(s*.11,.173,0),brass);
    }
    p.box(brass,0,.241,0,.056,.028,.029,.005);
    p.add(disk(.006,.015,.003,9).translate(0,.241,0),dark);
    p.add(hoop(.028,.006,0,20).translate(0,.247,0),edge);
  }
  const geometry=p.end();
  geometry.computeBoundingBox();
  return geometry;
}

function halfWire() {
  const p=new Paint();
  p.add(pipe(Array.from({length:8},(_,i)=>[span*i/7,.39*(i/7)**2,0]),.006,15),gunmetal);
  p.add(new CylinderGeometry(.012,.012,.116,7).rotateZ(pi/2).translate(.061,0,0),brass);
  return p.end();
}
function line() {
  const p=new Paint();
  p.add(new CylinderGeometry(.005,.005,1,6).translate(0,.5,0),steel);
  return p.end();
}

export function helpers<T>(ctx:GameContext,register:Register<T>,put:(b:T,m:Matrix4,key:number)=>void) {
  const metal=ctx.materials.get({key:'objects.instruments',id:'brass',instanced:true,
    params:{color:0xffffff,metalness:.52,roughness:.365,detail:.33,wet:.13,local:1}});
  const batch=(name:string,geo:ReturnType<typeof tool>)=>register('helper.'+name,geo,metal,new Matrix4(),6);
  const cable=batch('span',halfWire()), thread=batch('line',line());
  const tools={longExposure:batch('shutter',tool('longExposure')),
    secondSkin:batch('cape',tool('secondSkin')),coil:batch('spool',tool('coil'))};
  const plastic=ctx.materials.get({
    key:'objects.rainFilm',id:'shopGlass',instanced:true,
    params:{local:1,density:.06,dirt:1.12,wave:.12,roughness:.46,twoSided:1},
  });
  plastic.forceSinglePass=true;
  const film=register('helper.film',rainFilm(),plastic,new Matrix4(),6);
  const m=new Matrix4(),aux=new Matrix4(), scale=new Vector3();
  return (piece:StreetPiece,time:number,plane:number,distance:number)=>{
    for(let i=0;i<piece.helpers.length;i++) {
      const h=piece.helpers[i];
      if(h.at>distance+92||h.at<distance-12)continue;
      const y=ctx.street.roadHeight(h.at)+h.y,z=plane-h.at,top=Math.max(10.8,y+.86);
      // Over a crossing the two ends go diagonally back to the near corner.
      const at=h.at-piece.startDistance;
      const dz=piece.crossing?(at<piece.length/2?at+.63:at-piece.length-.63):0;
      const length=Math.hypot(span,dz)/span;
      for(let side=-1;side<=1;side+=2) {
        m.makeRotationY(Math.atan2(-dz,side*span)).scale(scale.set(length,1,1)).setPosition(0,top,z);
        put(cable,m,h.id*2+(side>0?1:0));
      }
      if(h.taken)continue;
      put(thread,m.makeScale(1,top-y-hook,1).setPosition(0,y+hook,z),h.id);
      m.makeRotationZ(.057*Math.sin(time*2.51+h.id)).setPosition(0,y+hook,z);
      m.multiply(aux.makeRotationY(.29*Math.sin(time*1.93+h.id))).multiply(aux.makeTranslation(0,-hook,0));
      put(tools[h.kind],m,h.id);
      if(h.kind==='secondSkin')put(film,m,h.id);
    }
  };
}
