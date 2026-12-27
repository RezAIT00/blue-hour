// Small things carried to the gutter and pressed into the setts. Local +Z
// looks inward towards the road. Y follows its crown at x = 4.06 m.
import {BufferGeometry,Float32BufferAttribute} from 'three';
import {pi,tau,both,steel,zinc,pewter,black,white,red,cream,leaf,bronze,brass,tyre} from './detail.mjs';

export const paper=[14,0xffffff,1.55,[13,139,189,353]];
const keys=[14,0xffffff,1.12,[226,130,127,119]],
  label=[14,0xffffff,1.13,[367,131,138,117]],
  chalk=[14,0xffffff,1.06,[229,269,269,124]];
const autumn=[0xb08130,0xa06f36,0xc88a27,0x82642d,0x72653a,0xbb5632,0x988637];
// Keep a torn, uneven silhouette above the film, a flat centre and one high tip.
function planeLeaf(m,x,z,k,r) {
  const tone=[12,autumn[k%7],.96];
  const a=6.71*k+.63*Math.sin(7*k);
  m.group([x,.0018+.001*Math.sin(k)**2,z],[0,a,0],()=>{
    // Fan around the base of the central vein. Each successive edge
    // subtends a positive angle so even the notches are closed.
    const fine=m.fine;
    const edge=fine?[[0,1],[10,.64],[18,.73],[28,.37],[39,.51],[49,.77],
      [55,.73],[62,1.04],[74,.84],[79,.92],[87,.77],[100,.48],[110,.73],
      [119,.94],[126,.68],[136,.78],[149,.64],[156,.67],[171,.47],[180,.63]]
      :[[0,1],[51,.76],[109,.91],[180,.63]];
    const boundary=[...edge,...edge.slice(1,-1).reverse().map(([angle,len])=>[360-angle,len])];
    const vertices=[0,.001,0],uv=[.5,.5],faces=[];
    const shape=(angle,len)=>{
      const t=pi*angle/180;
      const e=len*Math.cos(t),w=len*Math.sin(t)*(.78+.058*Math.sin(k+2*t));
      return [e*r,.002*w*w+.0026*e**4+.001*Math.sin(6*w+e*3)+(k%3===0?.009*w**4:0),-r*w];
    };
    for(const [i,[angle,len]] of boundary.entries()){
      const [x,y,z]=shape(angle,len);
      vertices.push(x,y,z);
      uv.push(.5+.45*x/r,.5-.45*z/r);
      faces.push(0,i+1,1+(i+1)%boundary.length);
    }
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(vertices,3));
    g.setAttribute('uv',new Float32BufferAttribute(uv,2));
    g.setIndex(faces);
    g.computeVertexNormals();
    m.add(g,tone,undefined,undefined,undefined,[r*2,r*2]);
    if(!fine)return;
    const vein=[5,0x846335];
    m.rod(vein,[-r*1.16,.003,0],[r*.89,.002,0],.00105,4,.00036,true);
    for(const angle of [62,119,241,298])
      m.rod(vein,[0,.00125,0],shape(angle,.93),.00065,3,.00016,true);
  });
}
function leafFall(m,count) {
  // Derive the pockets from the leaf number. Both levels land on the
  // same stones irrespective of how many triangles the last leaf used.
  for(let i=0;i<count;i++) {
    const x=(i/(count-1)-.5)*1.27+.066*Math.sin(i*4.37+1.87);
    let z=-.068+.134*Math.sin(i*2.6+.47)**2;
    if(count===9 && x>-.206 && x<.431)z=-.071+.026*Math.sin(4.72*i);
    planeLeaf(m,x,z,i,.027+.022*Math.sin(3.47*i+.61)**2);
  }
}
// A heel has creased the polypropylene and depressed the near quadrant.
// Keep the raised sip slot on the opposite side of the crease.
function lid(m) {
  m.group([.291,.0015,.068],[.012,.21,-.025],()=>{
    if(!m.fine){m.rod(white,[0,0,0],[0,.009,0],.045,7);return;}
    const lip=[[.047,0],[.047,.004],[.044,.006],[.04,.012],[.037,.013],
      [.029,.013],[.027,.009],[.024,.008],[0,.008]];
    m.sheet([13,0xfff7e6,1.68],24,8,(u,v)=>{
      const [r,h]=lip[v*8],x=r*Math.sin(tau*u),z=r*Math.cos(tau*u);
      const fold=Math.max(0,Math.min(1,(z-.38*x-.003)*47));
      return [x*(1+.052*fold),h*(1-.79*fold)+.0033*Math.abs(Math.sin(371*x))*fold,.961*z-.006*fold];
    },false,[.283,.06]);
    m.box(black,[0,.013,-.033],[.011,.001,.005]);
    m.rod(black,[0,.008,0],[0,.0086,0],.0015,6);
  });
}
function stub(m,x,z,angle,remaining) {
  m.group([x,.0037,z],[0,angle,0],()=>{
    const roll=(tone,a,b,r1,r2)=>m.rod(tone,[a,0,0],[b,0,0],r1,7,r2);
    roll([6,0xd79e47,1.35],0,.018,.0038,.0037);
    roll([8,0xdbcaa0,1.82],-.0004,.0002,.003,.003);
    roll([8,0xfff8e3,1.69],.018,.018+remaining,.0039,.0036);
    roll([6,0x442a14],.018+remaining,.022+remaining,.004,.003);
    roll([14,0x6b6557],.022+remaining,.024+remaining,.0035,.0017);
  });
}
function wrist(m){
  // Scissor cuts near the adhesive square, then a torn, wrinkled end.
  m.group([.119,.0016,.073],[0,.392,0],()=>{
    const strip=(u,v,raise=0)=>[
      .155*(u-.5)+.0037*Math.sin(23*v)*u**13,
      .0014*Math.sin(9*u+v)**2+.014*Math.max(0,u*7-6)**2+.0024*(1-v)**4+raise,
      .019*(.5-v)+.0062*Math.sin(6*u)];
    m.sheet([8,0xc64332,1.36],15,5,strip,false,[.156,.019]);
    m.sheet([8,0xdacbb7,1.54],2,3,(u,v)=>strip(.024+.111*u,.042+.916*v,.00036));
    for(let j=0;j<6;j++)
      m.sheet([8,0xf6dca2,1.52],1,2,(u,v)=>strip(.271+.074*j+.021*u+.024*Math.abs(2*v-1),.21+.58*v,.00035));
  });
}
function spill(m,trash) {
  m.group([0,0,0],[-.0414,0,0],()=>{
    leafFall(m,trash?9:14);
    if(!trash)return;
    lid(m);
    if(!m.fine)return;
    wrist(m);
    stub(m,.187,.004,.659,.008);
    stub(m,.415,-.021,-2.13,.002);
    m.group([-.106,.0021,.024],[0,-.527,0],()=>{
      m.sheet(paper,7,14,(u,v)=>[(u-.5)*.078+.005*Math.sin(6*v),
        .002*Math.sin(11*v+u*4)**2+.017*Math.max(0,1-7*v)**2+.011*Math.max(0,7*v-6)**2,
        (.5-v)*.149+.0017*Math.sin(19*u)]);
    });
    m.tube([13,0x98611d],[[-.369,.003,.05],[-.429,.004,.009],[-.456,.007,.045],[-.437,.005,.059],
      [-.418,.004,.028],[-.498,.003,.014]],.0022,13,4);
    m.box([13,0xe49c2b],[-.422,.004,.019],[.011,.006,.008]);
  });
}
export function gutter(m){spill(m,true);}
export function leaves(m){spill(m,false);}

// Old gummed bills, one corner rolled underneath, and clear tape residue
// fixed to the front of channel stock. Direction varies with the pole.
export function pasted(m) {
  for(const [i,h] of [.684,.949,1.049,1.424,1.53,1.72].entries()) {
    const y=h-.04;
    const tone=[paper,label,keys,cream,paper,chalk][i];
    m.sheet(tone,7,5,(u,v)=>[(u-.5)*.064, y+v*(i===0?.208:.086)+.004*u+.004*Math.sin(6*u)*v**4,
      .0129-.0145*Math.max(0,Math.abs(u-.5)*3-.78)+.014*(v*u)**5],true);
  }
  m.tube(tyre,[[-.034,1.429,-.018],[.032,1.431,-.018],[.033,1.432,.009],[-.033,1.429,.018]],.0025,8,3,true);
}

export function serviceBox(m) {
  const {box,rod,hoop,tube,fine}=m;
  const oxide=[3,0x637466],green=[3,0x2d503f];
  box(oxide,[.019,1.161,.083],[.294,.453,.177],.018);
  box(green,[.019,1.165,.177],[.289,.436,.019],.009);
  box(oxide,[.019,1.17,.191],[.276,.412,.014],.006);
  rod(pewter,[.011,1.244,.191],[.011,1.244,.234],.091,fine?21:8);
  for(const x of [-.051,.083])rod(zinc,[x,-.019,.052],[x,.993,.052],.017,fine?10:5);
  rod(oxide,[.017,1.295,.066],[.017,3.152,.066],.014,fine?11:5);
  if(!fine)return;
  rod([13,0xd4cbb3],[.011,1.244,.231],[.011,1.244,.24],.079,22);
  hoop([1,0x595446],[.011,1.244,.242],.083,.008,[0,0,0],26,6);
  box(black,[.011,1.263,.241],[.109,.032,.004]);
  for(let j=0;j<6;j++){
    const x=-.034+j*.018;
    box([13,0xc5bf9a],[x,1.263,.244],[.013,.023,.004]);
    box(black,[x,1.259+.007*Math.cos(j*3),.247],[.008,.01,.002]);
  }
  for(let i=0;i<4;i++){
    const x=-.038+i*.033;
    rod(white,[x,1.217,.239],[x,1.217,.244],.015,10);
    const a=i*4.34;
    rod(black,[x,1.217,.245],[x+.012*Math.sin(a),1.217+.012*Math.cos(a),.245],.0016,4);
  }
  for(const x of [-.094,.133])for(const h of [.993,1.341])rod(steel,[x,h,.195],[x,h,.207],.0061,6);
  box(bronze,[-.111,1.106,.21],[.041,.055,.023],.006);
  m.sheet(keys,1,1,(u,v)=>[.001+.131*u,1.011+.071*v-.006*u,.2]);
  for(const h of [.265,.878,1.427,1.954,2.83]){
    const x=h<1?-.051:.017;
    box(pewter,[x,h,.051],[.065,.025,.051],.007);
    for(const dx of [-.021,.021])rod(steel,[x+dx,h,.077],[x+dx,h,.085],.0045,6);
  }
  tube(black,[[.034,3.12,.069],[.159,3.38,.059],[.346,3.47,.039],[.52,3.5,.021],[.57,3.48,-.03]],.009,14,6);
  tube(tyre,[[.138,1.094,.066],[.228,1.129,.065],[.238,1.27,.072],[.203,1.87,.061],
    [.163,2.14,.029],[.154,2.16,-.026]],.009,17,5);
  // A separate bib at knee height, packing nut and cruciform handle.
  rod(bronze,[.196,.491,-.045],[.196,.491,.145],.023,12);
  rod(brass,[.196,.51,.136],[.196,.435,.154],.019,11);
  for(let i=0;i<6;i++)rod(steel,[.196,.457-i*.004,.151],[.196,.459-i*.004,.151],.021,10);
  rod(zinc,[.196,.503,.11],[.196,.576,.11],.009,8);
  rod(brass,[.196,.509,.11],[.196,.531,.11],.017,6);
  hoop(red,[.196,.576,.11],.043,.005,[pi/2,0,0],14,5);
  for(const s of both)rod(red,[.196-.031,.576,.11+s*.031],[.196+.031,.576,.11-s*.031],.005,7);
  rod(pewter,[.196,.576,.11],[.196,.587,.11],.009,6);
}

export function doormat(m) {
  const {box,rod,ball,fine}=m;
  const husk=[7,0x835d37];
  box(tyre,[0,.003,0],[.798,.009,.401],.004);
  box(husk,[0,.009,0],[.749,.009,.357],.004);
  if(!fine)return;
  for(let i=-11;i<=11;i++)box([2,0x352c25],[0,.014,.015*i],[.717,.003,.002]);
  for(const s of both)box(black,[s*.353,.014,0],[.005,.003,.328]);
  for(let i=0;i<48;i++){
    const r=.002+.004*m.rand();
    ball([1,0x79817e],[(m.rand()-.5)*.716,.014,(m.rand()-.5)*.339],[r,.38*r,r],6,3);
  }
  // A wetted heel and tread on the coconut fibres.
  m.group([.116,.015,.042],[0,.32,0],()=>{
    for(let j=0;j<6;j++)for(const s of both)box([13,0x383328],[s*.017,0,-.099+j*.016],[.034,.001,.008],0,[0,s*.41,0]);
    for(let j=0;j<4;j++)box([13,0x392b20],[0,0,.047+j*.012],[.054,.001,.006]);
  });
}

export function sill(m) {
  const {rod,turn,sheet,fine}=m;
  for(let i=0;i<3;i++)m.group([.19*(i-1),0,.014*Math.sin(i)],[0,2.28*i,0],()=>{
    const c=[3,[0xa75732,0x345449,0xb49a6c][i]];
    if(!fine){rod(c,[0,0,0],[0,.128,0],.061,7,.078);m.ball(leaf,[0,.193,0],[.088,.093,.088],7,4);return;}
    rod([2,0x281c14],[0,-.001,0],[0,.0012,0],.066,16);
    turn(c,[0,-.003,0],[[.062,0],[.063,.02],[.078,.106],[.085,.107],[.085,.13],[.076,.13],[.075,.103]],18);
    rod([14,0x483325],[0,.101,0],[0,.116,0],.075,12);
    for(let j=0;j<23;j++){
      const a=j*2.4,r=.046+.104*m.rand(),h=.107+m.rand()*.187;
      const point=(t,b)=>[Math.cos(a)*r*t+Math.sin(a)*b,.108+h*t-.116*t**3+.42*Math.abs(b),
        Math.sin(a)*r*t-Math.cos(a)*b];
      const k=.23+.28*m.rand();
      rod([12,0x8f9533],[0,.111,0],point(k,0),.0019,3,.0012,true);
      sheet([12,[0x72963f,0xa5a544,0x336447,0x79984e][j%4]],6,2,(u,v)=>point(k+(1-k)*u,(v-.5)*.064*Math.sin(pi*u)**.82));
    }
  });
}
