// Loads left on a painter's swing stage. All dimensions are nominal metres.
// One steel batch for the deck and its cargo, one cloth batch for the net.
import {orient, X, signs} from './geometry.mjs';
import {skin,line} from './coach.mjs';
const b='basket_steel', net='basket_webbing', tau=Math.PI*2;
const cream=0xdad4bb, teal=0x1f534a, grey=0x78766b, charcoal=0x282929;
const sat=x=>Math.max(0,Math.min(1,x));
const shade=(pt,n,c)=>{
  const wave=Math.sin(181*pt.x+43*n.y)*Math.sin(119*pt.y-37*n.x+pt.z*56);
  c.multiplyScalar(.90+.1*wave+.072*n.y);
};

export function netting(g,i,d) {
  const x=-2.16+i*.72;
  const torn=(d>0?i===2:i===4),seed=i*7.9+d;
  const palette=[0x467d8f,0x4a859c,0x478591,0x487f8c,0x366979,0x4a8092];
  function point(u,v,lobe=0) {
    const gather=Math.sin(u*Math.PI);
    const xy=seed+v*2.4+u*37+Math.sin(v*6+u*12+seed);
    const curl=Math.sin(xy)*.012+.006*Math.sin(2.09*xy-.4)+.02*Math.sin(u*11-v*4+seed);
    const tension=.009*Math.sin(v*43+u*9+seed)*(1-gather);
    const rolled=torn?lobe*.024*Math.max(0,v-.42)*Math.sin(u*Math.PI):0;
    const dip=(.043+.026*Math.sin(seed))*gather*v*v+.008*Math.cos(v*5+u*13)*gather;
    return [x+.72*u,-.478+1.108*v-dip+rolled,d*(.403+gather*(.011+curl)+tension)];
  }
  const lip=(v,sign)=>{
    const slit=sat((v-.54)*7)*(.057+.068*Math.sin(5*v+3.2));
    return .51+.17*Math.sin(v*4+3.8)-.055*Math.sin(v*13)+sign*slit;
  };
  for(const sign of torn?signs:[0]){
    const cols=sign?14:23;
    const rows=line(21,v=>line(cols,u=>{
      const t=sign===0?u:sign<0?u*lip(v,sign):lip(v,sign)+(1-lip(v,sign))*u;
      const p=point(t,v,sign);
      const fold=sign?Math.pow(sign<0?u:1-u,3)*sat(4*(v-.51)):0;
      p[1]-=fold*(sign<0?.208:.047);
      p[2]-=d*fold*(.065+.036*Math.cos(26*v));
      return p;
    }));
    skin(g,net,palette[(i+(d<0?2:0))%6],rows,d<0,(p,n,c,uv)=>{
      const u=(p.x-x)/.72,v=1-uv[1];
      const hem=sat((Math.abs(u-.5)-.432)*21), seam=v>.953;
      const wet=sat((.207-v)*7+.18*Math.sin(24*u+seed)+.07*Math.cos(u*63));
      const fold=Math.sin(seed+v*2.4+u*37+Math.sin(v*6+u*12+seed));
      const sag=.87+.16*fold+.08*Math.cos(u*16-v*4+seed);
      const rail=.48*Math.exp(-Math.pow((p.y-.057)/.05,2));
      c.multiplyScalar((seam?.54:1)*sag*(1-.47*hem)*(1-.61*wet)*(1-rail));
      // Fixed thread spacing across the rip, knotted border clear of holes.
      uv[0]=u*8;uv[1]=(1-v)*12;
    });
    // Sewn edge follows the sag, even where the net is ripped away.
    const top=rows.at(-1);
    for(let j=0;j<top.length-1;j++)g.rod(b,0x234453,top[j],top[j+1],.009,5,.009,true);
    if(sign){
      for(let j=12;j<rows.length;j++){
        const p=sign<0?rows[j].at(-1):rows[j][0];
        const q=[p[0]-sign*(.01+.014*Math.sin(j)),p[1]-.024-.025*Math.cos(j*1.78),p[2]-.015*d];
        g.rod(b,0x759191,p,q,.00165,4,.0006,true);
      }
    }
  }
}

export function equipment(g) {
  let state=24902;
  const rand=()=>((state=(1664525*state+1013904223)>>>0)/4294967296);
  const up=orient(X,Math.PI/2);
  const floor=-.512;
  // Rolled rims, wire bails and paint runs on two reused pails.
  for(const [x,z,r,h,paint,band] of [[-1.38,.08,.166,.405,cream,teal],[.94,-.078,.142,.337,0xa56e39,0xe0cba5]]){
    const top=floor+h;
    const hoop=(y,R,tint,tube)=>g.ring(b,tint,[x,y,z],R,tube,up,26,5);
    g.rod(b,paint,[x,floor,z],[x,top,z],r*.891,24,r,true,shade);
    g.rod(b,band,[x,top-h*.6,z],[x,top-h*.239,z],r*.939,24,r*.979,true);
    hoop(top,r,grey,.009);
    hoop(top-.044,r*.991,paint,.005);
    hoop(floor+.009,r*.895,charcoal,.007);
    g.rod(b,0x797469,[x,top,z],[x,top-.11,z],r-.005,24,r-.011,true);
    g.rod(b,0x938877,[x,top-.115,z],[x,top-.107,z],r-.009,26);
    const path=line(19,a=>[x+(r+.012)*Math.cos(a*Math.PI),top-.075+(r+.029)*Math.sin(a*Math.PI),z+.085*Math.sin(a*Math.PI)]);
    for(let i=0;i<19;i++)g.rod(b,i>=7&&i<=11?charcoal:grey,path[i],path[i+1],i>=7&&i<=11?.009:.003,6,undefined,true);
    for(const s of signs)g.rod(b,grey,[x+s*r*.93,top-.075,z],[x+s*(r+.018),top-.075,z],.013,8);
    for(let j=0;j<17;j++){
      const a=tau*rand(),run=.026+rand()**2*.214;
      const end=(v,r)=>[x+r*Math.sin(a),top-v,z+r*Math.cos(a)];
      g.rod(b,0xe5dfc9,end(0,r+.003),end(run,r*(1-.109*run/h)+.003),.003+rand()*.004,5,.002);
    }
  }
  // Drooping hose with overlapping windings and a brass connector.
  const hose=0x243234;
  const path=line(123,t=>{
    const a=t*4.48*tau-.62,r=.215+.048*Math.cos(a*.239);
    return [-.37+Math.cos(a)*r,floor+.019+t*.143,.042+Math.sin(a)*r*.858];
  });
  path.push([-.7,-.396,.026],[-.855,-.471,.061],[-.988,-.492,.042]);
  for(let j=1;j<path.length;j++)g.rod(b,hose,path[j-1],path[j],.0175,6,.0175,true);
  g.rod(b,0xb69251,path.at(-1),[-1.055,-.492,.036],.019,8);
  g.rod(b,charcoal,[-1.05,-.492,.036],[-1.056,-.492,.036],.013,8);

  // Worn palm folded over the handrail. Cuff and fingers hang on opposite sides.
  const x=.432,leather=0xc69a52;
  g.box(b,leather,[x,.697,.47],[.117,.018,.081],null,.007,shade);
  g.box(b,0x9c733c,[x,.649,.421],[.119,.095,.019],orient(X,-.09),.007,shade);
  g.box(b,0x453631,[x,.606,.419],[.129,.018,.021],orient(X,-.09),.004);
  g.box(b,leather,[x,.671,.505],[.111,.052,.019],null,.008,shade);
  for(let j=0;j<4;j++){
    const dx=(j-1.5)*.027,dy=[.073,.089,.083,.063][j];
    const a=[x+dx,.651,.504],mid=[x+dx*1.063,.651-dy*.53,.507],tip=[x+dx*1.21,.651-dy,.499];
    g.rod(b,leather,a,mid,.0127,8,.011);
    g.rod(b,0x916637,mid,tip,.011,8,.009);
  }
  g.rod(b,leather,[x-.046,.676,.489],[x-.084,.624,.491],.019,9,.013);

  // Spilled primer across the deck, and old white scrape marks on the rails.
  for(let i=0;i<106;i++){
    const x=(i%2?-.94:1.26)+(rand()-.5)*.87,z=(rand()-.5)*.683,r=.004+.023*rand()**3;
    // Oblique splashes stretch along the deck. Break the rim where
    // the liquid met grit on the deck, without a separate decal draw.
    const phi=i*2.39996;
    g.rod(b,i%3?0xd4cfbe:0x787061,[x,floor-.003,z],[x,floor+rand()*.001,z],r,r>.012?11:5,r,false,(p,n,c)=>{
      const a=Math.atan2(p.z,p.x);
      const k=.89+.18*Math.sin(3*a+phi)+.13*Math.sin(5*a-phi)+.21*Math.cos(2*a+phi);
      p.x*=k*1.16;
      p.z*=k*.86;
      c.multiplyScalar(.81+.15*Math.cos(phi)+.04*n.y);
    });
  }
  for(const d of signs){
    for(let j=0;j<64;j++){
      const x=(rand()-.5)*4.28,y=[-.464,.067,.659][j%3]+(rand()-.5)*.044;
      g.rail(b,rand()>.35?0xd6d1bf:0x515657,[x,y,d*.497],[x+.008+rand()*.091,y+.007*(rand()-.5),d*.497],.0018+.003*rand(),.0016);
    }
    for(let j=0;j<42;j++){
      const x=(j%2?-.92:1.28)+(rand()-.5)*.57,y=-.453+rand()*.012;
      g.rod(b,cream,[x,y,d*.496],[x,y,d*.499],.003+.011*rand()**3,6);
    }
  }
}
