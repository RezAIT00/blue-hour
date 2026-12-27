import {pi,tau,both,steel,black,zinc,pewter,brass,bronze,tar,rust,tyre,cream,white,red} from './detail.mjs';

import {servicePanels} from './relay.mjs';
import {pasted} from './sweep.mjs';
const type={
  E:['40000646','0333'],G:['41301001051636454323'],'-':['0343'],
  V:['002640'],N:['06004640'],W:['0014233440'],S:['400003434606'],T:['0040','2026'],
  D:['06003041453606'],O:['103041453616050110'],A:['06103046','1343'],Y:['002340','2326'],
  P:['06003041423303'],M:['0600234046'],H:['0006','4046','0343'],R:['06003041423303','2346'],
  I:['0040','2026','0646'],L:['000646'],B:['06003041423303','3344453606'],2:['01103041420646'],
  4:['400343','3036'],5:['4000033344453606'],6:['400006464303'],8:['033342413010010305163645443303'],
  0:['103041453616050110'],9:['4600000343'],1:['11002026','0646'],F:['060040','0333'],
};
// Sign writer's line alphabet on a four by six grid. Flat foil paint,
// coplanar joins concealed by a tiny overlap at ends.
function words(m,c,x,y,z,label,advance,h,w) {
  for(let k=0;k<label.length;k++)for(const path of type[label[k]]??[]) {
    const px=x+advance*(k-label.length/2+.114);
    for(let j=0;j+3<path.length;j+=2) {
      const ax=px+path[j]*advance*.194,ay=y+(.5-path[j+1]/6)*h;
      const bx=px+path[j+2]*advance*.194,by=y+(.5-path[j+3]/6)*h;
      const l=Math.hypot(bx-ax,by-ay),dx=(bx-ax)/l,dy=(by-ay)/l;
      m.sheet(c,1,1,(u,v)=>[(ax+bx)*.5+dx*(u-.5)*(l+w*.8)-dy*(v-.5)*w,
        (ay+by)*.5+dy*(u-.5)*(l+w*.8)+dx*(v-.5)*w,z]);
    }
  }
}
const midnight=[3,0x25404d], faded=[3,0x39505a], scarlet=[3,0xae241e], ivory=[3,0xe6e1cb];

// A rounded steel drop with a recessed mouth, raised end seams and padlock.
// Half-width : rise of the vault, proportions from the blue box photograph.
export function postbox(m) {
  const {box,rod,sheet,group,fine,turn}=m;
  const r=.292,y=.813,w=.363;
  // The sky adds blue. Start with a warmer green enamel than the adjacent press boxes.
  const midnight=[3,0x5c7060], faded=[3,0x697d6b];
  servicePanels(m,midnight,faded);
  box(midnight,[0,.403,0],[w*2,.826,2*r],.008);
  // Box has a real opening through the curved crown. Its cheeks disappear
  // into the barrel and a sloped chute returns from the lip to the black void.
  // All three parts use one piece of wet enamel. Match the ends of each
  // angular course before cutting the chute so no slit splits the highlight.
  const lip=.099,head=.766,mouth=.209;
  const full=(a,b,start,end,n)=>{
    const crop=[9+247*(a+w)/w,367+(1-end/pi)*132,247*(b-a)/w,132*(end-start)/pi];
    sheet([3,0x596e5b,1,crop],1,n,(u,v)=>{
      const t=start+v*(end-start);
      return [a+(b-a)*u,y+(r-.001)*Math.sin(t),r*Math.cos(t)];
    });
  };
  if (fine) {
    full(-w,w,0,lip,2);
    full(-w,-mouth,lip,head,10);
    full(mouth,w,lip,head,10);
    full(-w,w,head,pi,32);
  } else full(-w,w,0,pi,8);
  for(const s of both) {
    const x=s*(w-.021);
    if(fine) {
      rod(midnight,[x-.004,y,0],[x+.004,y,0],r,42,r,true);
      sheet(faded,1,22,(u,v)=>[x+.026*(u-.5),y+(r+.004)*Math.sin(pi*v),(r+.004)*Math.cos(pi*v)]);
      for(const j of both) {
        box(faded,[x,.404,j*r],[.028,.819,.008],.003);
        box(midnight,[x,.004,j*(r-.012)],[.069,.014,.061],.004);
        rod(pewter,[x+s*.022,.007,j*r],[x+s*.022,.018,j*r],.008,6);
        for(let i=0;i<9;i++) {
          const h=.052+i*.09;
          rod(faded,[x,h,j*r],[x,h,j*(r+.008)],.0054,6);
        }
      }
      for(let i=0;i<12;i++) {
        const a=pi*i/12;
        rod(faded,[x,y+.292*Math.sin(a),.292*Math.cos(a)],[x,y+.301*Math.sin(a),.301*Math.cos(a)],.005,6);
      }
      if(s<0) continue;
      // All four fasteners and seams sit outside the hinged door.
      box(black,[0,.418,.294],[.627,.787,.006],.002);
      box(midnight,[0,.421,.298],[.615,.77,.01],.005);
      for(const h of [.126,.658])rod(faded,[.305,h,.302],[.305,h+.082,.302],.009,8);
    }
  }
  if(!fine) {
    box([2,0x10111a],[0,.932,.274],[.413,.19,.018],0,[-.392,0,0]);
    box(faded,[0,.855,.267],[.429,.019,.075]);
  }
  if(fine){
    for(const s of both) {
      sheet(midnight,1,11,(u,v)=>{
        const a=lip+v*(head-lip);
        return [s*mouth,y+(r-.001)*Math.sin(a),.107+u*(r*Math.cos(a)-.107)];
      },true,[.16,.21]);
      box(faded,[s*.211,.876,.247],[.009,.011,.088],.003,[-.26,0,0]);
    }
    box([2,0x0c1120],[0,.93,.104],[.426,.214,.02]);
    box(black,[0,1.004,.162],[.411,.016,.101]);
    box(faded,[0,.873,.204],[.426,.016,.197],.005,[.329,0,0]);
    box(midnight,[0,.883,.19],[.421,.02,.151],.005,[.145,0,0]);
    box([2,0x0a1019],[0,.904,.147],[.4,.031,.086],.004,[-.1,0,0]);
    box(faded,[0,.846,.284],[.426,.016,.032],.005);
    box([13,0xb9c7be],[0,.888,.228],[.223,.009,.063],.002,[.25,0,0]);
    for(let i=0;i<6;i++)rod(faded,[.194-i*.077,.825,.29],[.194-i*.077,.825,.298],.005,7);
    box(midnight,[-.277,.754,.313],[.068,.076,.018],.008);
    rod(pewter,[-.277,.754,.32],[-.277,.754,.34],.022,12);
    rod(brass,[-.277,.754,.335],[-.277,.754,.344],.016,12);
    box(black,[-.277,.754,.345],[.002,.018,.002]);
    words(m,white,0,.772,.305,'MAIL',.03,.03,.004);
    box(midnight,[0,.65,.307],[.216,.166,.008],.002);
    box([6,0xd7d5c5],[0,.65,.312],[.192,.145,.003]);
    for (const s of both)for(const t of both)rod(zinc,[s*.089,.65+t*.064,.312],[s*.089,.65+t*.064,.316],.0034,7);
    box([13,0x88362b],[0,.666,.314],[.155,.006,.001]);
    words(m,midnight,0,.694,.315,'6 PM',.028,.025,.005);
    for(let i=0;i<6;i++)box(midnight,[-.016,.647-i*.009,.315],[.113-m.rand()*.049,.003,.001]);
  }
}

export function newsbox(m,late=false) {
  const {box,rod,group,fine}=m,colour=late?[3,0x235367]:[3,0xab402c];
  const mast=late?'EVE':'TODAY', paper=[6,late?0xd0c0a0:0xddd6c6];
  box(black,[0,.042,0],[.397,.097,.398],.009);
  box(colour,[0,.509,0],[.432,.922,.44],.009);
  box(colour,[0,.968,0],[.445,.022,.452],.006);
  box(black,[0,.633,.222],[.388,.552,.011],.005);
  box(colour,[0,.638,.227],[.374,.534,.012],.005);
  box([13,0x33312f],[0,.632,.235],[.308,.406,.007],.003);
  box(paper,[-.003,.625,.24],[.263,.379,.006],.002,[0,0,-.022]);
  box(colour,[-.079,1.052,.086],[.213,.169,.214],.008);
  box(black,[-.077,1.049,.199],[.169,.11,.028],.004);
  if(!fine)return;
  words(m,late?[6,0x642a22]:black,0,.774,.244,mast,late?.061:.046,.051,.008);
  // One tiny two-ink front-page illustration, drawn in the paper frame.
  box([6,late?0x98705b:0x9ba4a0],[-.042,.676,.244],[.153,.104,.001]);
  rod(paper,[late?-.019:-.091,.704,.244],[late?-.019:-.091,.704,.2448],.014,15);
  for(let i=0;i<10;i++) {
    const h=.017+.039*m.rand()+((late?3:6)===i?.028:0),x=-.109+i*.0149;
    box([6,i%3===0?0x3c4646:0x565956],[x,.626+h*.5,.2453],[.015,h,.0008]);
    if(h>.057)box(black,[x,.626+h,.2454],[.004,.021,.0007]);
    for(let j=0;j<Math.floor(h*113)-1;j++){
      if(m.rand()>.53)box(paper,[x-.003,.632+.008*j,.246],[.002,.003,.00035]);
    }
  }
  box(black,[-.042,.618,.245],[.153,.003,.001]);
  for(let j=0;j<2;j++) for(let i=0;i<18;i++)
    box(black,[-.071+.08*j,.598-i*.008,.245],[.074-m.rand()*.021,.0018,.001]);
  for(let i=0;i<27;i++)box(black,[.077,.713-i*.009,.245],[.052-m.rand()*.015,.002,.001]);
  for(const s of both) {
    box(colour,[s*.157,.901,.242],[.033,.031,.049],.004);
    rod(zinc,[s*.178,.941,.226],[s*.178,.941,.23],.007,7);
    box(steel,[s*.112,.364,.236],[.067,.048,.004],.002);
    rod(pewter,[s*.112-.036,.364,.239],[s*.112+.036,.364,.239],.0075,7);
    group([s*.218,.67,0],[0,pi*.5*s,0],()=>{
      words(m,cream,0,.074,0,late?'EVE':'TO',late?.109:.164,.14,late?.024:.034);
      words(m,cream,0,-.122,0,late?'PM':'DAY',late?.149:.119,late?.089:.139,late?.016:.023);
      box(cream,[0,-.228,.001],[.357,.011,.001]);
    });
  }
  rod(chromeGrey,[-.177,.901,.267],[.177,.901,.267],.011,9);
  box(pewter,[-.104,1.064,.216],[.083,.059,.007],.003);
  box(tyre,[-.104,1.064,.22],[.006,.039,.002]);
  rod(brass,[-.029,1.055,.214],[-.029,1.055,.231],.02,10);
  words(m,cream,0,.232,.222,mast,late?.081:.066,.08,.012);
  for(let j=0;j<4;j++)box(black,[.136,.081+.013*j,.222],[.091,.005,.002]);
}
const chromeGrey=[0,0xbdb7b3];
export function evening(m){newsbox(m,true);}

// The green time limit hangs lower than the two-plate stop. Both mount
// to the same punched channel with the same foot and square-head bolts.
export function parkingShort(m) { parking(m,true); }
export function parking(m,short=false) {
  const {box,rod,sheet,fine}=m, green=[3,0x145138], old=[1,0x81816a];
  const top=short?2.557:2.9195;
  const paint=(c,x,y,w,h,z=.025)=>sheet(c,1,1,(u,v)=>[x+(u-.5)*w,y+(v-.5)*h,z],false,[w,h]);
  const panels=short?[[2.312,.417]]:[[2.628,.457],[2.257,.247]];
  if(!fine) {
    box(old,[0,top/2,0],[.067,top,.03]);
    for(const [y,h] of panels)paint(ivory,0,y,.305,h,.021);
    // With only a few pixels per word, preserve the ink coverage, gaps
    // between words and the light lettering inside the red band.
    if(short) {
      paint(green,-.023,2.444,.022,.085);
      paint(green,.011,2.461,.046,.041);
      paint(green,-.092,2.343,.046,.047);
      paint(green,.028,2.343,.043,.039);
      paint(green,.091,2.343,.048,.045);
      paint(green,-.067,2.246,.109,.023);
      paint(green,.067,2.246,.104,.023);
      paint(green,0,2.164,.19,.017);
      for(const s of both)paint(green,s*.142,2.312,.009,.391);
    } else {
      paint(scarlet,0,2.787,.291,.118);
      words(m,ivory,-.044,2.795,.029,'N',.076,.052,.017);
      paint(ivory,.044,2.795,.067,.063,.029);
      paint(scarlet,.044,2.795,.033,.032,.031);
      paint(scarlet,-.092,2.653,.067,.033);
      paint(scarlet,-.013,2.654,.062,.027);
      paint(scarlet,.079,2.653,.089,.033);
      for(const s of both)paint(scarlet,s*.066,2.55,.104,.023);
      paint(scarlet,0,2.491,.228,.014);
      paint(green,-.09,2.308,.051,.039);
      paint(green,.056,2.308,.111,.039);
      paint(green,0,2.21,.055,.047);
      paint(green,.09,2.19,.079,.014);
    }
    return;
  }
  const mid=(top-.0135)/2;
  box(old,[0,mid,0],[.04,top+.0135,.021],.003);
  for(const s of both)box(old,[s*.027,mid,-.008],[.022,top+.0085,.01],.003,[0,s*.703,0]);
  for(const [y,h] of panels)box(ivory,[0,y,.021],[.305,h,.006],.0024);
  const arrow=(c,x,y,w,dir=1)=>{
    paint(c,x,y,w,.011);
    for(const s of both)sheet(c,1,1,(u,v)=>{
      const t=dir>0?1-u:u;
      return [x+dir*(w*.5-.035*t),y+s*.023*t+(v-.5)*.012,.025];
    });
  };
  if(short) {
    for(const s of both) {
      paint(green,s*.142,2.312,.005,.394);
      paint(green,0,2.312+s*.197,.286,.005);
    }
    words(m,green,0,2.443,.025,'P',.08,.079,.014);
    words(m,green,0,2.343,.025,'2 HR',.061,.054,.01);
    words(m,green,0,2.246,.025,'8AM-6PM',.035,.037,.006);
    arrow(green,0,2.164,.196,-1);
  } else {
    paint(scarlet,0,2.787,.291,.118);
    words(m,white,0,2.795,.027,'NO',.086,.064,.011);
    words(m,scarlet,0,2.653,.026,'STOPPING',.032,.05,.0055);
    words(m,scarlet,0,2.55,.026,'8AM-6PM',.035,.037,.0054);
    words(m,green,0,2.308,.026,'2 HR',.063,.058,.009);
    words(m,green,0,2.21,.026,'P',.069,.062,.012);
    arrow(scarlet,0,2.491,.238);
    arrow(green,.092,2.187,.079);
  }
  for(let j=0;j<55;j++)sheet([1,0x22231e],2,1,(u,v)=>[
    (u-.5)*.011,.047+.037*j+(v-.5)*(u===.5?.012:.006),.01095]);
  for(const h of short?[2.134,2.495]:[2.154,2.354,2.429,2.831])rod(pewter,[0,h,.021],[0,h,.031],.008,6);
  if(!short)pasted(m);
  for(const s of both) {
    const y=short?1.14:.41;
    box([13,0xd3caae],[0,y+s*.116,.013],[.036,.048,.001],0,[0,0,s*.052]);
    paint([3,0x413625],s*.004,y-.002+s*.116,.017,.029,.014);
  }
  box(rust,[0,.008,0],[.116,.039,.118],.012);
}

export function cone(m) {
  const {box,turn,hoop,rod,fine,sheet}=m,axis=[pi/2,0,0];
  // Both colours lie on the SAME frustum. A single nine-sided cone used
  // to stand proud of the tape when viewed from further down the road.
  const r=y=>.142-(y-.076)*.167;
  const aspect=(x,y,z)=>Math.sin(1.3+Math.atan2(z,x));
  const grime=(x,y,z)=>{
    const grit=.7+.16*Math.sin(47*x+4*y)+.13*Math.cos(57*z-22*y);
    const base=Math.max(0,1-(y-.047)/.269);
    return (.79+.17*aspect(x,y,z))*(1-.71*base*grit);
  };
  const c=[3,0xe76827,1,undefined,grime], reflective=[13,0xf4efe1,1,undefined,grime];
  box(tyre,[0,.018,0],[.369,.046,.369],.021);
  box([2,0x45423d],[0,.04,0],[.343,.013,.343],.006);
  const n=fine?32:10;
  const shell=(ink,...heights)=>turn(ink,[0,0,0],heights.map(y=>[r(y),y]),n);
  if(fine) {
    turn(c,[0,0,0],[[.162,.047],[.155,.052],[.149,.071],[.142,.076]],n);
    shell(c,.076,.144,.196,.248,.32);
  }else shell(c,.046,.32);
  shell(reflective,.32,.389);
  shell(c,.389,.465);
  shell(reflective,.465,.585);
  if(!fine){shell(c,.585,.71);return;}
  turn(c,[0,0,0],[[r(.585),.585],[r(.624),.624],[r(.674),.674],[.041,.7],[.038,.709],
    [.032,.71],[.025,.705],[.025,.694],[.031,.647],[.075,.39]],n);
  for(const h of [.144,.248,.624])hoop(c,[0,h,0],r(h),.0025,axis,n,5);
  for(const h of [.32,.389,.465,.585])hoop([13,0xc4baa6],[0,h,0],r(h),.00075,axis,n,4);
  for(const s of both)for(const j of both)rod(tyre,[s*.137,.045,j*.137],[s*.137,.048,j*.137],.012,9);
  // Rubber runs left by tyres, with a second scuff through the upper band.
  for(let k=0;k<21;k++){
    const angle=2.4*k, length=.13+.97*m.rand(),thick=.0007+.005*m.rand();
    const h=k<15?.091+.136*m.rand():.292+.24*m.rand();
    sheet(k%3?[2,0x6b4833]:[2,0x3d3733],8,1,(u,v)=>{
      const a=angle+length*u, y=h+.021*u+.001*Math.cos(22*u)+(v-.5)*thick*(.2+Math.sin(pi*u));
      return [(r(y)+.00055)*Math.sin(a),y,(r(y)+.00055)*Math.cos(a)];
    });
  }
}
