import {BufferGeometry,Float32BufferAttribute,Vector3,CatmullRomCurve3,TubeGeometry} from 'three';
import {model,pi,tau,both,black,steel,pewter,zinc,bark,leaf,tar,rust} from './detail.mjs';

function taper(m,path,radius,end,segments,sides) {
  const spine=new CatmullRomCurve3(path.map(p=>new Vector3(...p)));
  const g=new TubeGeometry(spine,segments,1,sides);
  const v=g.attributes.position,p=new Vector3(),centre=new Vector3();
  for(let i=0;i<=segments;i++) {
    const t=i/segments;
    spine.getPointAt(t,centre);
    const r=radius*(1-t)+end*t;
    for(let j=0;j<=sides;j++){
      const k=i*(sides+1)+j;
      p.fromBufferAttribute(v,k).sub(centre).multiplyScalar(r*(1+.065*Math.sin(3*j*tau/sides+2*t))).add(centre);
      v.setXYZ(k,p.x,p.y,p.z);
      // Four full casts along the trunk. The seam falls on an existing ring.
      const strip=radius>.08&&segments>=24?Math.abs((4*t)%2-1):1-t;
      g.attributes.uv.setXY(k,j/sides,strip);
    }
  }
  // Sample the same curved centreline for the reflection and long views.
  if(m.reduced){
    if(radius>.08)taper(m.reduced,path,radius,end,7,6);
    else if(end===.007)taper(m.reduced,path,radius,end,2,4);
    else if(end===.0033||end===.002){
      const [x,y,z]=path[0], [a,b,c]=path.at(-1);
      m.reduced.sheet(bark,1,1,(u,v)=>[x+(a-x)*v+(u-.5)*.014,y+(b-y)*v,z+(c-z)*v+.007*u]);
    }
  }
  m.add(g,bark,undefined,undefined,undefined,[radius*tau,spine.getLength()]);
  return spine;
}
// The low planters keep their deeper green.
const greens=[0x45642b,0x697634,0x74803b,0x41582d,0x769349,0x546633,0x385334,0x6a7e3f,0x888936,0x7f8123];
// New shoots reach for the light above the canopy and around its perimeter.
// On the interior branches the weight of the rain pulls the blades down.
const olive=[0x576f2a,0x7c8335,0x87903b,0x546631,0x879e48,0x657633,0x476234,0x7e8d40,0x9c9536,0x909024];
function blade(m,p,az,tilt,length,width,droop,small=false) {
  const {rand}=m,palette=p[1]>1.8?olive:greens;
  const hue=[12,palette[Math.floor(rand()*palette.length)]];
  const heavy=p[1]>1.8&&p[1]<5.3&&Math.hypot(p[0],p[2])<1.2;
  const phase=tilt*3.618+.719*az;
  const pitch=(20+40*(phase-Math.floor(phase)))*pi/180;
  const down=Math.sin(pitch),out=Math.cos(pitch);
  const cos=Math.cos(az),sin=Math.sin(az),a=Math.sin(tilt),b=Math.cos(tilt),twist=.68*(rand()-.5);
  // A drooping, slightly off-axis end breaks the symmetry against the sky.
  // The two edges twist at different rates about the midrib.
  const skew=Math.sin(az*6.7+2.7*p[1]), girth=m.fine?.694+.095*skew:1;
  const xyz=(u,v)=>{
    const side=(v-.5)*width*girth*(.021+Math.sin(pi*u)**.73);
    const across=side+.114*width*skew*u*u;
    if(heavy){
      // Rotate the curved midrib as a whole. The hump rolls off faster at
      // the tip. Near and far blades meet at the same end point.
      const arch=length*u*(1-u)*(.58+.67*droop+.14*skew)*(.25+u);
      const t=length*u*out+arch*down;
      const h=arch*out-length*u*down+Math.abs(side)*.24+side*(twist+u*.39);
      return [p[0]+t*cos-sin*across,p[1]+h,p[2]+t*sin+cos*across];
    }
    const curl=Math.max(0,u-.63)**2;
    const t=length*(u*b-(.42+.13*skew)*curl);
    return [p[0]+t*cos-sin*across,
      p[1]+length*(u*a-droop*u*u-(.51+.32*skew)*curl)+Math.abs(side)*.24+side*(twist+u*.39),
      p[2]+t*sin+cos*across];
  };
  // The leaf alone uses both sides of one surface. Spend those faces on the
  // taper of the tip. The extra points on the larger leaves form a soft vein.
  const uv=small ? [0,.5,.101,.067,.341,.006,.66,.03,.89,.133,
    1,.5,.868,.844,.64,.971,.372,.981,.13,.913] :
    [0,.5,.087,.094,.254,.015,.471,.01,.718,.034,.916,.193,1,.5,
      .884,.844,.704,.942,.477,.986,.225,.978,.094,.874,.302,.5,.646,.5];
  const pos=[],f=[];
  for(let i=0;i<uv.length;i+=2)pos.push(...xyz(uv[i],uv[i+1]));
  if(small)f.push(0,1,9, 1,2,9, 2,8,9, 2,3,8, 3,7,8, 3,4,7, 4,6,7, 4,5,6);
  else {
    for(const j of [9,10,11,0,1,2])f.push(12,j,(j+1)%12);
    for(let j=3;j<9;j++)f.push(13,j,j+1);
    f.push(12,3,13, 12,13,9);
  }
  const g=new BufferGeometry()
    .setAttribute('position',new Float32BufferAttribute(pos,3))
    .setAttribute('uv',new Float32BufferAttribute(uv,2));
  g.setIndex(f.reverse());
  g.computeVertexNormals();
  // Match the same blade at both distances. Some stems show two tips
  // against the sky. Removing either one changes the outline of the crown.
  const i=m.leafNumber??0;
  m.leafNumber=i+1;
  g.userData.stage=1+Math.floor(24*((i*.618033988749895+.171)%1));
  if(m.reduced){
    // A broad triangular leaf with its point exactly at the end of the
    // curved one. Preserve projected area around the two shoulders.
    const flat=new BufferGeometry()
      .setAttribute('position',new Float32BufferAttribute([
        ...xyz(.099,-.975),...xyz(1,.5),...xyz(.099,1.975)],3))
      .setAttribute('uv',new Float32BufferAttribute([.114,.024,1,.5,.114,.976],2));
    flat.setIndex([0,2,1]);
    flat.computeVertexNormals();
    flat.userData.stage=g.userData.stage;
    m.reduced.add(flat,hue,undefined,undefined,undefined,[length,width]);
  }
  m.add(g,hue,undefined,undefined,undefined,[length,width]);
  // Preserve the random sequence of the twigs after removing reverse faces.
  rand();rand();
}

// Not a billboarding crown: every leaf and every shoot is fixed to a branch.
// Two levels of forks, short lateral twigs and little separate clumps at their
// tips. Street and building sides have been pruned back to keep the flight clear.
export function tree(m) {
  const {box,group,rod,hoop,fine,rand}=m;
  group([0,0,0],[.02,0,0],()=>{
    box(tar,[0,-.012,0],[1.88,.031,1.217],.009);
    for(const s of both) {
      box(black,[s*.92,.006,0],[.038,.018,1.21],.005);
      box(black,[0,.006,s*.59],[1.874,.018,.038],.005);
      box(black,[0,.008,s*.312],[1.83,.017,.018]);
      for(let i=0;i<=(fine?30:5);i++) {
        const x=(i/(fine?30:5)-.5)*1.782;
        const off=Math.sqrt(Math.max(0,.214**2-x*x));
        box([3,0x413c38],[x,.005,s*(.586+off)/2],[fine?.038:.212,.018,.591-off]);
      }
      if(fine)for(let j=0;j<7;j++) {
        const z=(j-3)*.185;
        rod(pewter,[.92*s,.008,z],[.92*s,.018,z],.009,6);
      }
    }
    if(fine){
      hoop(black,[0,.008,0],.212,.012,[pi*.5,0,0],32,5);
      for(let k=0;k<21;k++) {
        const x=(rand()-.5)*1.713,z=(rand()-.5)*1.162;
        m.ball(tar,[x,.013,z],[.014*rand()+.004,.007,.018],6,3);
        if(k%3===0) {
          const a=rand()*tau;
          const tone=[12,k%2?0xb67a35:0xb19947];
          const start=[x,.019,z];
          rod(tone,[x-.016*Math.cos(a),.018,z-.016*Math.sin(a)],start,.0013,3,.0007,true);
          m.sheet(tone,4,2,(u,v)=>{
            const t=(v-.5)*.029*(.003+Math.sin(u*pi)**.83);
            return [x+.053*u*Math.cos(a)-t*Math.sin(a),.019+.317*Math.abs(t)+.003*u*u,z+.053*u*Math.sin(a)+t*Math.cos(a)];
          },true,[.052,.029]);
        }
      }
    }
  });
  if(!fine){
    tree({...model(true),reduced:m});
    return;
  }
  const trunk=taper(m,[[0,-.035,0],[.025,.139,0],[-.021,.461,.019],[-.064,1.681,-.035],
    [-.029,2.01,.018],[.097,2.603,.063],[.044,3.348,.071],[.131,4.019,.091]],
    .096,.022,fine?24:7,fine?13:6);
  if(fine) {
    for(let j=0;j<6;j++) {
      const a=j*tau/6,dx=Math.cos(a),dz=Math.sin(a);
      taper(m,[[.02+dx*.023,.245,dz*.026],[dx*.107,.061,dz*.109],[dx*.202,-.025,dz*.199]],.034,.017,5,6);
    }
    for(let j=0;j<4;j++) {
      const h=.441+rand()*1.214;
      const p=trunk.getPointAt(h/4);
      m.ball([10,0x6a6356],[p.x+.036,h,p.z+.055],[.025,.039,.022],8,5);
    }
  }
  const branchCount=12;
  for(let i=0;i<branchCount;i++) {
    const t=.476+i*.042;
    const base=trunk.getPointAt(t);
    const a=2.4*i+.117*rand(),run=1.036-.031*i+.16*rand(),rise=.834+.67*rand();
    const d=Math.cos(a)*run,e=Math.sin(a)*run;
    const point=(u,v,bend=0)=>[base.x+u*d-bend*e,base.y+v*rise,base.z+u*e+bend*d];
    const branch=taper(m,[base.toArray(),point(.23,.216,.032),point(.372,.447,-.067),
      point(.832,.623,.03),point(1,1,.08)],.035-i*.0015,.007,fine?7:2,fine?6:4);
    // Clusters do not all point towards the sky.
    for(let j=0;j<5;j++) {
      const tip=branch.getPointAt(.415+.145*j);
      const b=a+(j%2?1.036:-1.35)+rand()*.133,r=.19+.18*rand();
      const end=[tip.x+Math.cos(b)*r,tip.y+.21+.26*rand(),tip.z+Math.sin(b)*r];
      const mid=[(tip.x+end[0])*.5,(tip.y+end[1])*.5+.02,(tip.z+end[2])*.5];
      taper(m,[tip.toArray(),mid,end],.0105,.0033,3,4);
      for(let q=0;q<6;q++) {
        const az=b+q*2.41, fq=.35+.129*q;
        const p=tip.clone().lerp(new Vector3(...end),fq).toArray();
        const finish=[p[0]+.131*Math.cos(az),p[1]+.058+.14*rand(),p[2]+.131*Math.sin(az)];
        rod(bark,p,finish,.0037,3,.0019,true);
        blade(m,finish,az,.027+rand()*.84,.166+rand()*.10,.137+rand()*.05,.34,q%2===0);
        blade(m,finish,az+1.83,.376+rand()*.56,.19,.12,.412,true);
        blade(m,finish,az-1.59,.142+rand()*.6,.153,.119,.45,true);
        blade(m,p,az+.84,.336+rand()*.6,.158,.119,.29,true);
      }
    }
  }
  // Laterals that stayed in the shadow of their neighbours. These fill the
  // gaps between the long outer branches without enlarging the silhouette.
  if(fine) for(let i=0;i<17;i++) {
    const a=i*2.387, p=trunk.getPointAt(.592+.023*i), radius=.355+.33*rand();
    const b=p.clone().add(new Vector3(radius*Math.cos(a),.467+.12*rand(),radius*Math.sin(a)));
    const c=p.clone().lerp(b,.43);
    c.y-=.096;
    const fork=taper(m,[p.toArray(),c.toArray(),b.toArray()],.011,.002,4,4);
    for(let j=0;j<14;j++) {
      const pos=fork.getPointAt(.272+.055*j);
      blade(m,pos.toArray(),a+2.405*j,rand()*.923,.203+.066*rand(),.157,.371,true);
    }
  }
}

// Tall fluted, dark glazed terracotta with runners escaping over the lip.
export function planter(m) {
  const {turn,hoop,rod,rand,fine}=m;
  const glaze=[3,0x304137], lip=[3,0x4d574b];
  if(fine){
    turn(glaze,[0,0,0],[[.012,-.005],[.216,-.005],[.232,.009],[.232,.034],[.215,.044],
      [.219,.061],[.238,.114],[.27,.366],[.269,.411],[.294,.429],[.298,.454],[.294,.462],
      [.273,.471],[.253,.46],[.255,.328]],36);
    for(const [r,h] of [[.222,.055],[.257,.243],[.29,.432],[.291,.461]])hoop(lip,[0,h,0],r,.005,[pi/2,0,0],36,5);
    for(let i=0;i<35;i++){
      const a=tau*i/35,dx=Math.cos(a),dz=Math.sin(a);
      rod(glaze,[.232*dx,.107,.232*dz],[.263*dx,.413,.263*dz],.011,5,.009,true);
    }
  } else {
    rod(glaze,[0,-.005,0],[0,.431,0],.219,12,.271);
    rod(lip,[0,.426,0],[0,.464,0],.296,12);
  }
  rod(tar,[0,.394,0],[0,.435,0],.258,fine?24:9);
  if(!fine) {
    planter({...model(true),pot:true,reduced:m});
    return;
  }
  for(let i=0;i<49;i++) {
    const a=2.4*i,dx=Math.cos(a),dz=Math.sin(a),r=Math.sqrt((i+.5)/49);
    const base=[dx*.184*r,.427,dz*.184*r],h=.517+.158*(1-r)+.177*rand();
    const tip=[.268*r*dx,h,.268*r*dz];
    rod([12,0x42572a],base,tip,.004,4,.002,true);
    if(m.reduced)m.reduced.sheet(leaf,1,1,(u,v)=>[base[0]*(1-v)+v*tip[0]+(u-.5)*.009,
      base[1]*(1-v)+v*tip[1],base[2]*(1-v)+v*tip[2]+u*.003]);
    for(let j=0;j<9;j++){
      const q=(j+1)/9,at=base.map((v,k)=>q*tip[k]+(1-q)*v);
      blade(m,at,a+j*2.41,.491+rand()*.692,.124+rand()*.056,.048+rand()*.032,.598+rand()*.296);
    }
  }
}
