import {BufferGeometry,Float32BufferAttribute} from 'three';
import {pi,tau,both,steel,black,zinc,pewter,brass,bronze,tar,rust} from './detail.mjs';

// In No. 36's brick return, double leaf 505 mm behind the masonry.
// The cast channel encloses O3's rectangular handle mounts.
export function handles(m) {
  const {box,rod,hoop,tube,group,fine,turn,ball}=m;
  // The old bell board is let into the south jamb. Four ivory call
  // buttons with slots and worn label strips under the glass.
  group([.699,1.409,-.26],[0,-pi/2,0],()=>{
    box(bronze,[0,0,0],[.124,.424,.012],.003);
    if(!fine)return;
    for(let j=0;j<4;j++){
      const y=(1.5-j)*.093;
      rod(brass,[.026,y,.003],[.026,y,.018],.017,14);
      rod([13,0xf2e5cd],[.026,y,.017],[.026,y,.025],.011,13);
      box(brass,[-.021,y,.009],[.057,.032,.01],.002);
      box([6,0xfcefd7],[-.021,y,.015],[.048,.023,.003]);
      for(let i=0;i<2;i++)box(black,[-.021,y+.004-i*.008,.017],[.022+m.rand()*.019,.0017,.001]);
    }
    for(const side of both)for(const end of both){
      rod(brass,[.051*side,.198*end,.006],[.051*side,.198*end,.008],.004,8);
      box(black,[.051*side,.198*end,.0081],[.006,.0008,.0008],0,[0,0,side+end]);
    }
  });
  if(fine){
    // An old note on the recessed panel and torn tape at its top corners.
    m.sheet([14,0xf4e5c7,1,[13,139,189,353]],6,9,(u,v)=>[.282+.114*u,1.182+.203*v+.009*u,-.504+.018*u**5*(1-v)**6]);
    for(const x of [.301,.378])box([13,0xc7b78d],[x,1.392,-.503],[.037,.018,.001],0,[0,0,x===.301 ? .33:-.37]);
  }
  for(const s of both)group([s*.055,1.07,-.506],[0,0,0],()=>{
    box(bronze,[0,0,.002],[.094,.428,.006],.0028);
    box(brass,[0,0,.006],[.087,.417,.005],.0023);
    box([9,0xb58948],[0,0,.025],[.039,.271,.039],.006);
    for(const end of both) {
      const y=end*.133;
      if(fine) {
        turn(brass,[0,y,.008],[[.03,0],[.03,.003],[.029,.0042],[.022,.007],[.021,.009],
          [.025,.013],[.024,.016],[.016,.018],[.014,.023],[.014,.052],[.011,.06],[.002,.06]],20,[pi/2,0,0]);
        for(const x of [-.032,.032]) {
          ball(bronze,[x,end*.19,.009],[.0046,.0046,.002],12,6);
          box(black,[x,end*.19,.011],[.0066,.00072,.0005],0,[0,0,.22+x*23+end]);
        }
        for(const k of [0,1,2])hoop(bronze,[0,end*(.093+.004*k),.08],.0126,.00086,[pi/2,0,0],16,4);
      } else rod(brass,[0,y,0],[0,y,.073],.017,6);
    }
    if(fine) {
      tube([9,0xffd277],[[0,-.133,.041],[0,-.133,.064],[0,-.121,.077],[0,-.092,.08],
        [.001,0,.081],[0,.092,.08],[0,.121,.077],[0,.133,.064],[0,.133,.041]],.0125,36,16);
      for(const x of [-.037,.037])box(brass,[x,0,.009],[.002,.372,.002],.0008);
      rod(bronze,[0,-.178,.006],[0,-.178,.015],.018,18);
      rod(brass,[0,-.178,.0145],[0,-.178,.017],.013,16);
      box(black,[0,-.178,.0171],[.002,.015,.001],.0002,[0,0,-.146]);
    } else rod(brass,[0,-.133,.072],[0,.133,.072],.0125,7);
  });
}

function lens(m,x,z,glass,patched,phase) {
  const points=[],uv=[],normal=[],indices=[],n=20;
  // The edge is seated in putty. Across the worn crown, a small lean
  // breaks up the reflected sky from one pane to the next.
  const leanX=.021*Math.sin(phase*7.45),leanZ=.024*Math.cos(phase*2.21);
  const height=patched?.0003:.0011+.0015*m.rand();
  for(const j of [0,1])for(let k=0;k<n;k++) {
    const a=tau*k/n,si=Math.sin(a),co=Math.cos(a);
    const r=j?.026:.033, slope=patched?.021:j?height*45:.28;
    const y=.00483+(j?height*.52:0)+.00017*Math.sin(3*a+phase);
    points.push(r*si,y-r*(leanX*si+leanZ*co),r*co);
    const nx=slope*si+leanX,nz=slope*co+leanZ;
    normal.push(nx,Math.sqrt(1-nx*nx-nz*nz),nz);
    uv.push(.5+14.4*r*si,.5+14.4*r*co);
    if(j) {
      const next=(k+1)%n;
      indices.push(k,next,k+n,k+n,next,next+n,k+n,next+n,2*n);
    }
  }
  points.push(0,.00483+height,0);
  normal.push(leanX,Math.sqrt(1-leanX*leanX-leanZ*leanZ),leanZ);uv.push(.5,.5);
  const g=new BufferGeometry();
  g.setIndex(indices);
  for(const [key,array,size] of [['position',points,3],['normal',normal,3],['uv',uv,2]])
    g.setAttribute(key,new Float32BufferAttribute(array,size));
  const absorption=(u,y,v)=>{
    const radius=Math.hypot(u-x,v-z)/.033;
    return Math.max(.12,1.29-1.18*radius**5+.14*Math.sin(191*u+42*v+phase));
  };
  // The worn glass scatters the sky more than the standing water on
  // the pillar box. Keep the streaks and scuffs above its polished band.
  const tile=patched?[14,0x807e76,1,[18,3,31,27]]:[3,glass,.7,[32+39*phase,105,101,113],absorption];
  m.add(g,tile,[x,0,z]);
}

export function vault(m) {
  const {box,group,rod,rand,fine,turn}=m;
  // Match the round lights of No. 36 (art/street/vault.py). Each
  // replacement fits a single 1280 x 640 bay with a 3 mm perimeter gap.
  // The 14 mm web covers both the light bed and its inset caps. The
  // lower face intersects the pavement and closes the edges on the slope.
  group([0,.010,0],[.02,0,0],()=>{
    const iron=[2,0x414141],panel=[2,0x383936],lead=[1,0x494540];
    box(iron,[0,-.004,0],[1.274,.016,.634],.003);
    for(const s of both) {
      box(panel,[s*.624,.004,0],[.025,.0065,.631],.002);
      box(panel,[0,.004,s*.304],[1.223,.0065,.025],.002);
      if(fine)for(const t of both)for(const x of [.304,.599]) {
        rod(lead,[t*x,.006,s*.304],[t*x,.008,s*.304],.009,8);
        box(black,[t*x,.008,s*.304],[.014,.0007,.0014],0,[0,t*x*8,0]);
      }
    }
    const glass=[0x554f59,0x494a51,0x615f69,0x464e4a,0x615454];
    const sx=1.205/13,sz=.565/6;
    for(let j=0;j<6;j++)for(let i=0;i<13;i++) {
      const x=(i-6+(j%2?.15:-.15))*sx,z=(j-2.5)*sz;
      const hue=glass[Math.floor(rand()*glass.length)];
      const patch=(j===1&&i>=9&&i<=11)||rand()<.061;
      if(fine) {
        turn(rand()<.13?lead:panel,[x,0,z],[[.042,.00365],[.041,.0055],
          [.0363,.0058],[.035,.0046],[.032,.0041]],20);
        lens(m,x,z,hue,patch,(23*i+7*j)%9);
        if(i<12&&j<5){
          const pin=[(i-5.5)*sx,.004,z+sz/2];
          turn(lead,pin,[[.006,0],[.005,.0022],[.00001,.0022]],7);
        }
      } else m.sheet(patch?[14,0x847b72]:[13,hue,.7],2,1,(u,v)=>
        [x+.066*(u-.5),.0059,z-(u===.5?.068:.038)*(v-.5)]);
    }
  });
}
