// Stock the counter in the same metre coordinates as vendor.mjs. The 512 px
// printer's page shares the existing KTX images and uses no transparent layer.
import {CatmullRomCurve3,OctahedronGeometry,Vector3} from 'three';
import {pi,tau,both,steel,zinc,cream,red,black,tyre,pewter,brass,chrome,white,bronze} from './detail.mjs';

function wrap(m,x,y,z,n,h,r,label,angle) {
  m.sheet([13,0xffffff,1,[5,126+label*96,308,86]],n,1,(u,v)=>{
    const a=tau*(u+Math.round(angle*n/tau)/n);
    return [x+r*Math.sin(a),y+v*h,z+r*Math.cos(a)];
  });
}
const tin=[0,0xf5f6ed], glass=[13,0x6a9aa1], napkin=[8,0xfff7ec];
export function drinks(m) {
  const {turn,box,rod,group,rand,fine}=m;
  // A returned lip on the display and a second row half raised on an old
  // fruit box. The narrow gaps keep the labels in the shop reflection.
  box(steel,[-.485,1.377,.337],[.423,.036,.009]);
  box(steel,[-.272,1.377,0],[.009,.036,.68]);
  box([5,0xb0865a],[-.553,1.404,-.011],[.176,.084,.622]);
  if(fine)for(let j=0;j<3;j++)box([5,0x6a452c],[-.464,1.376+.027*j,-.01],[.002,.003,.601]);
  for(const [i,label] of [2,2,0,0,1,0,1,2,0,1,2,2].entries()){
    const high=i>=8, x=(high?-.511:-.334)+.005*Math.sin(i*3.87);
    const z=high?-.237+.144*(i-8):-.262+.074*i,y=high?1.446:1.363;
    if(!fine) {
      rod([13,[0xb42517,0x156e75,0xe28b21][label]],[x,y,z],[x,y+.122,z],.033,6);
      continue;
    }
    const n=11;
    turn(tin,[x,y,z],[[.027,0],[.033,.009],[.033,.105],[.029,.116],[.029,.121],[0,.119]],n);
    wrap(m,x,y+.008,z,n,.098,.0335,label,rand()*pi);
    box(pewter,[x+.009,y+.121,z],[.01,.001,.017],0,[0,.78*i,0]);
  }
  for(let i=0;i<6;i++) {
    const x=-.611+.005*Math.cos(i*1.22),z=-.227+i*.091,y=1.446;
    if(!fine){rod(glass,[x,y,z],[x,y+.206,z],.034,6,.02);continue;}
    const n=11;
    turn(glass,[x,y,z],[[.021,0],[.035,.007],[.033,.031],[.035,.05],
      [.035,.138],[.029,.154],[.014,.179],[.014,.199]],n);
    wrap(m,x,y+.044,z,n,.076,.0357,3,-1+i*.87);
    rod([13,i<4?0xf1f0e4:0x457283],[x,y+.195,z],[x,y+.212,z],.017,9);
  }
  if(!fine)return;
  // Towel pinned under the lip, twisted lower corner and fraying weft.
  const towel=(u,v)=>{
    const a=u-.5, q=1-v, h=Math.max(0,q-.266), b=17*a+.61*Math.sin(h*4);
    return [-.515+.186*a+.032*h+.009*Math.sin(b)*h,1.402-.291*h+.004*Math.sin(b)+a*h*.062,
      .283+Math.min(.27,q)*.323+.032*h*Math.sin(b)+.02*Math.sin(6*h)];
  };
  m.sheet([13,0xffffff,1,[333,295,170,205]],20,13,towel);
  for(let i=0;i<13;i++){
    const a=rand(),[x,y,z]=towel(a,0);
    rod(napkin,[x,y,z],[x+.001,y-.006*rand()-.002,z],.00059,3,.0003,true);
  }
  // A small bunch of loose drinks in the gap beside the cups.
  group([-.397,.94,.289],[0,-.06,0],()=>{
    for(let i=0;i<2;i++){
      const x=.077*i,z=.024*(1-i);
      const c=[13,i?0x7e2118:0xb55418];
      turn(c,[x,0,z],[[0,0],[.035,.005],[.035,.127],[.032,.146],[.014,.176],[.014,.19]],13);
      wrap(m,x,.034,z,13,.077,.0357,i?0:2,-1.7+i*.42);
      rod(tin,[x,.187,z],[x,.202,z],.017,10);
    }
  });
}

function lunch(m) {
  const {rod,box,group,sheet,rand}=m;
  // Two baked knots on a folded paper sleeve on the back of the round lid.
  // The left tail dives under and the right tail crosses above it.
  group([.392,1.003,.041],[-.018,-.31,0],()=>{
    sheet(napkin,9,7,(u,v)=>[(u-.5)*.229,.0006+.0023*Math.sin(u*5+v*3)**2,(.5-v)*.128]);
    for(let i=0;i<2;i++)group([0,.013+i*.0295,0],[0,i*.26,0],()=>{
      const path=[[-.063,.01,.031],[.026,.024,-.024],[.05,.005,-.056],
        [.08,.001,-.041],[.086,.001,.002],[.052,.002,.033],[.003,.003,.046],
        [-.056,.003,.032],[-.088,.002,.003],[-.078,.001,-.045],[-.05,.001,-.056],
        [-.026,.004,-.022],[.021,.007,.006],[.061,.012,.034]];
      // The seam lies underneath. Stretch the two tails thin, let the
      // belly rise, then score it lengthwise before the dough goes in.
      const centre=new CatmullRomCurve3(path.map(p=>new Vector3(...p)));
      const count=i?55:39, sides=i?10:8, frames=[];
      for(let j=0;j<=count;j++){
        const u=j/count, p=centre.getPointAt(u), dir=centre.getTangentAt(u);
        const side=new Vector3(dir.z,0,-dir.x).normalize();
        const top=dir.clone().cross(side);
        frames.push({p,side,top,dir});
      }
      const shape=(u,v,tip=0)=>{
        const {p,side,top,dir}=frames[Math.round(u*count)],a=(v-.5)*tau;
        const score=Math.exp(-(((u-.51)/.094)**4))*Math.exp(-((a-.13*Math.sin(u*62))**2)*13);
        const belly=.00365*Math.exp(-(((u-.51)/.15)**2));
        const radius=(.0127+belly+.00164*Math.sin(pi*u)+.00059*Math.sin(32*u-a+i)
          +.00043*Math.sin(72*u+3*a)-.00245*score)*Math.cos(.777*tip);
        const y=radius*Math.cos(a);
        return p.clone().addScaledVector(dir,.0117*Math.sin(.777*tip))
          .addScaledVector(side,Math.sin(a)*radius)
          .addScaledVector(top,y<0?y*.84:y).toArray();
      };
      const bread=[14,i?0xfff8e6:0xeccbad,1,[228,410,275,91],(x,y,z)=>
        .95+.086*Math.sin(153*x+65*y)*Math.cos(124*z-32*x)+.047*Math.cos(291*z+178*x)];
      // Tuck the tapered ends into the belly without a second shell.
      sheet(bread,count+4,sides,(u,v)=>{
        const j=Math.round(u*(count+4))-2,k=Math.min(count,Math.max(0,j));
        return shape(k/count,v,j-k);
      });
      // Seat rock salt in the baked surface, with the light-catching
      // faces at a different angle on each crystal.
      for(let j=0;j<(i?34:12);j++){
        const u=.013+.968*(j+.74*rand())/(i?34:12);
        const v=.5+.169*Math.sin(4.772*j+1.57*i)*Math.sqrt(rand());
        const [x,y,z]=shape(u,v), r=.00135+.00102*rand();
        m.add(new OctahedronGeometry(1),[8,0xfffbea,1.52],[x,y-.00029,z],
          [rand()*3,rand(),2.6*rand()],[r*1.17,r*.85,r],[.023,.022]);
      }
    });
  });
  // Spring tongs on the right tray. Two scoops curl and meet at the fold.
  group([-.138,.995,.106],[0,-.12,0],()=>{
    for(const s of both){
      sheet(chrome,13,3,(u,v)=>[(v-.5)*(.023+.014*u**4),.006+.121*u**5*(1-u)+
        .019*Math.sin(u*pi)+s*(.001+.007*u)+.013*(v-.5)**2,(u-.5)*.248]);
      for(let k=0;k<5;k++)rod(tin,[.007*k-.014,.007+s*.007,.112],[.007*k-.014,.011+s*.007,.128],.0031,5);
    }
    rod(pewter,[-.014,.009,-.11],[.014,.009,-.11],.005,8);
  });
  // Napkin bin, shiny half-moon retaining clip and standing folds.
  group([-.581,1.156,.139],[.072,.061,.038],()=>{
    box(steel,[0,0,0],[.136,.126,.151],.008);
    box(black,[0,.061,0],[.119,.009,.134]);
    for(let j=0;j<9;j++){
      const y=.094+.008*rand(),x=(j-4)*.011;
      box(napkin,[x,.078,0],[.0105,.044,.121]);
      sheet(napkin,2,5,(u,v)=>[x+.045*v*v,y+.059*v-.022*v**4+.008*u,(u-.5)*.118+.012*v*v]);
    }
    box([13,0x245673],[.068,.008,0],[.002,.026,.102]);
    rod(zinc,[-.068,-.037,.076],[.068,-.037,.076],.0041,6);
  });
}

export function service(m) {
  const {box,rod,turn,tube,hoop}=m;
  lunch(m);
  // Gas bottle in a bent cradle behind the axle. A line from the regulator
  // returns down the windward side to the manifold.
  const bottle=[3,0x838d86];
  m.group([-.862,.249,-.01],[0,0,0],()=>{
    box(pewter,[0,0,0],[.28,.026,.307]);
    for(const s of both)rod(zinc,[-.108,0,s*.133],[.16,.152,s*.133],.01,6);
    turn(bottle,[0,.013,0],[[.101,0],[.101,.019],[.126,.076],[.126,.326],
      [.117,.364],[.086,.393],[.033,.407],[.026,.421]],18);
    hoop(tyre,[0,.181,0],.128,.006,[pi/2,0,0],18,4,[1,1,2]);
    rod(bronze,[0,.42,0],[0,.467,0],.017,8);
    rod(brass,[0,.435,0],[0,.435,.064],.019,8);
    hoop(red,[0,.47,0],.042,.005,[pi/2,0,0],15,4);
    rod(bronze,[0,.447,0],[0,.479,0],.011,6);
    for(let j=0;j<3;j++){
      const a=j*tau/3;
      rod(red,[0,.47,0],[.041*Math.cos(a),.47,.041*Math.sin(a)],.0047,6);
    }
    rod(brass,[0,.435,.049],[-.011,.431,.081],.012,6);
    rod(zinc,[.115,.199,.201],[.151,.199,.201],.017,7);
    rod(bronze,[.134,.199,.201],[.158,.199,.201],.02,6);
    tube(tyre,[[0,.436,.063],[-.092,.398,.133],[-.054,.256,.181],[.15,.198,.202]],.009,15,5);
  });
}

export function pendant(m) {
  const {turn,rod,tube,hoop,fine}=m;
  // Retaining bracket and cage around the little service bulb.
  rod(pewter,[-.04,2.113,-.336],[-.145,2.051,.03],.009,6);
  rod(black,[-.145,2.051,.03],[-.145,1.887,.03],.005,5);
  turn([3,0x32524a],[-.145,1.864,.03],[[.094,0],[.076,.011],[.037,.045],[.026,.049],[.026,.087]],fine?16:7);
  if(!fine)return;
  hoop(tin,[-.145,1.862,.03],.093,.0035,[pi/2,0,0],17,4);
  for(const s of both)tube(pewter,[[-.065,1.866,.03],[-.102,1.79,.03+s*.042],
    [-.157,1.782,.03+s*.042],[-.213,1.812,.03+s*.023],[-.218,1.866,.03]],.002,8,3);
  tube(tyre,[[-.141,1.937,.026],[-.19,2.012,-.076],[-.038,2.095,-.317],[-.05,1.69,-.321],[-.078,.944,-.355]],.0045,13,4);
}
export function water(m,k,hem) {
  if(k===5||k===7)return;
  const p=hem(.33+.37*m.rand(),1);
  // Pinched lip with an elongated base and a thin neck at the thread.
  const r=.0034+.0032*m.rand();
  m.turn([0,0xc5dded],p,[[0,-3*r],[r,-2*r],[.92*r,-1.5*r],[.39*r,-.5*r],[.7*r,.003]],8);
  if(k%3===1)m.ball(tin,[p[0],p[1]-.036-.011*k,p[2]],[.0025,.004,.0025],5,3);
}
