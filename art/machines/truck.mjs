// One compact cab-over delivery lorry. Local road at -1.50. The shutter is at
// z=0 and the platform lifts behind it. Parts match the four joints in motion.ts.
import { orient, signs, X, Y, Z } from './geometry.mjs';
import { skin, line, enamel } from './coach.mjs';

const black=0x1f2222, tyre=0x252524, iron=0x3e4647, zinc=0xaaa9a1, white=0xd9d5bf, red=0xa42316;
const amber=0xff9d1f, dark=0x232e31, yellow=0xdf8126;

import { stamp } from './stamp.mjs';
import { marker, spill } from './marker.mjs';

// Preserve both the chevrons on the edge and the return across the top in
// the mirror and on Low. She sees more of the return when flying high.
function chevrons(g,key) {
  for(let j=-7;j<=7;j++){
    const x=j*.14;
    skin(g,key,j%2?black:amber,[[[x-.11,-.48,1.606],[x+.029,-.48,1.606]],
      [[x-.03,-.362,1.606],[x+.109,-.362,1.606]],
      [[x-.022,-.351,1.597],[x+.117,-.351,1.597]],[[x+.032,-.343,1.527],[x+.171,-.343,1.527]]]);
  }
}

export function elevator(g) {
  const steel='platform_steel', light='platform_emitter', pad=.89;
  // Clear side channels for the fixed-length links and telescopic cylinders.
  // The full-width toe is beyond the sweep of both trunnions.
  g.box(steel,0x4a5254,[0,-.431,.681],[1.676,.119,1.002],null,.008);
  g.box(steel,0x4a5254,[0,-.431,1.391],[2.35,.119,.418],null,.008);
  for(let i=-3;i<=3;i++){
    const z=pad+.198*i;
    const toe=i>=2;
    g.box(steel,i%2?0x979891:0xa2a396,[0,-.367,z],[toe?2.33:1.67,.031,.196],null,.004);
    for(let j=-3;j<=3;j++)g.box(steel,zinc,[0,-.349,z+j*.025],[toe?2.193:1.517,.006,.005]);
  }
  // Parallel scuff marks in the tops of the extrusions, from the castors
  // of a trolley. Interrupt the marks at the joins between the sections.
  for(let j=0;j<68;j++){
    const k=j%7-3,x=(j%2?-.364:.416)+.084*Math.sin(43.327*j),z=pad+.198*k;
    const dz=.052+.035*Math.sin(j*8.34);
    g.rail(steel,j%3?0x6f736d:0xb9bdb6,[x,-.345,z-dz],[x+.011,-.345,z+dz],.004,.002);
  }
  // Folded warning nosing, with oblique stripes that return up the leading edge.
  g.box(steel,black,[0,-.421,1.593],[2.337,.136,.023],null,.004);
  chevrons(g,steel);
  for(const s of signs){
    g.box(steel,yellow,[s*.795,-.345,.683],[.073,.007,.979]);
    g.box(steel,yellow,[s*1.126,-.345,1.348],[.077,.007,.333]);
    g.box(steel,iron,[s*1.067,-.421,1.603],[.189,.11,.019],null,.007);
    marker(g,steel,light,[s*1.068,-.422,1.622],.094,.042,false,s<0);
    for(let j=0;j<5;j++)g.rod(steel,0x6f6b61,[s*.795,-.35,.258+.21*j],[s*.795,-.34,.258+.21*j],.009,6);
    for(const [y,z,r,to] of [[-.46,1.096,.039,1.092],[-.52,.9,.03,.919]]){
      g.box(steel,iron,[s*.806,y+.023,z],[.058,.081,.094],null,.009);
      g.rod(steel,zinc,[s*.821,y,z],[s*to,y,z],r,14);
    }
    // Trunnion bearings are coaxial with the links at both ends.
    const x=s*1.092, q=s*.919, length=Math.hypot(1.28,.475);
    const links='arms_steel',barrel='pump_steel',rod='piston_steel';
    g.box(links,iron,[x,0,length*.5],[.116,.107,length],null,.011);
    g.box(links,0x232a2b,[x+s*.057,0,length*.5],[.004,.066,length-.12]);
    g.box(links,0x4b5252,[x+s*.061,-.022,length*.5],[.005,.014,length-.22]);
    for(const z of [0,length]){
      g.rod(links,0x31393b,[x-.072,0,z],[x+.072,0,z],.061,14);
      g.rod(links,0x828484,[x-.081,0,z],[x+.081,0,z],.023,10);
    }
    g.rod(barrel,0x434c4f,[q,0,0],[q,0,.692],.056,14);
    g.rod(barrel,0x959c99,[q,0,.668],[q,0,.7],.064,16);
    g.rod(barrel,black,[q,0,.696],[q,0,.706],.039,12);
    g.rod(rod,0xbec4c1,[q,0,-.65],[q,0,0],.032,14);
    g.rod(rod,0x646762,[q-.052,0,0],[q+.052,0,0],.043,12);
  }
  spill(g,steel,signs.map(s=>[s*1.068,-.422,1.622]),.118,.065);
}

export function lorry(g,far=false){
  const b=far?'chassis_steel':'truck_steel',r=far?'chassis_rubber':'truck_rubber',c=far?'chassis_carPaint':'truck_carPaint',
    w=far?'chassis_glass':'truck_glass',f=far?'chassis_emitter':'truck_emitter';
  const box=(key,col,at,size,round=0,rot=null)=>g.box(key,col,at,size,rot,far?0:round);
  // Side walls and roof. The shadow of the head rail falls into a deep upper rebate.
  box(b,0xa9a99d,[0,.49,-2.18],[2.357,2.283,4.345],.017);
  box(b,0x212a2d,[0,-.785,-2.27],[2.098,.403,4.428],.023);
  box(b,iron,[0,-.966,.05],[1.624,.19,.18],.019);
  box(r,black,[0,.498,.001],[2.231,2.105,.02],.009);
  for(let j=0;j<10;j++){
    const y=-.43+j*.207;
    const grey=[0x525856,0x626662,0x686e6b,0x777976,0x818580,0x808480,0x797e79,0x7f827c,0x787c76,0x616960][j];
    box(b,grey,[0,y,.012],[2.2,.203,.019],.004);
    if(!far){
      // Dirt and oxide streaking down from the hinge pins.
      for(const s of signs)for(let k=0;k<5;k++){
        const x=s*(.921+.08*Math.sin(k*32.456+.17*j)), high=y+.061;
        const reach=.052+.089*(.5+.5*Math.sin(k*18.327+j*5.031+s));
        const hue=k%3===1?0x806049:0x54544e;
        skin(g,b,hue,[[[x-.0012,high-reach,.0221],[x+.0014,high-reach,.0221]],
          [[x-.003-k*.0008,high,.0221],[x+.004,high,.0221]]]);
      }
      box(b,0x989e98,[0,y+.091,.022],[2.19,.009,.004]);
      box(b,0x343b3d,[0,y-.091,.022],[2.19,.007,.004]);
      for(const s of signs){
        for(const x of [.284,.869])g.rod(b,0x454d50,[s*x,y+.072,.019],[s*x,y+.072,.026],.008,6);
      }
    }
  }
  for(let j=-4;j<=4;j++)box(b,j%2?red:white,[j*.157,-.966,.145],[.153,.081,.014]);
  for(const y of [-.555,1.578])box(b,zinc,[0,y,.041],[2.22,.112,.055],.005);
  for(const s of signs){
    box(b,0x485152,[s*1.148,.49,.024],[.088,2.3,.051],.004);
    box(b,0x92998f,[s*1.165,.49,.052],[.034,2.28,.009]);
    for(const y of [-.555,1.58]) {
      const x=s*(y<0?.659:.899);
      box(r,black,[x,y,.068],[.218,.082,.019],.005);
      marker(g,b,f,[x,y,.0875],.145,.051,far,s>0&&y>0);
    }
    box(b,black,[s*.709,-.962,.151],[.143,.097,.014],.004);
    marker(g,b,f,[s*.709,-.962,.167],.082,.062,far);
    box(b,iron,[s*.919,-.495,.057],[.149,.15,.099],.009);
    g.rod(b,zinc,[s*.84,-.495,.094],[s*.998,-.495,.094],.033,far?6:12);
    box(b,iron,[s*1.049,-.919,-.184],[.122,.191,.158],.01);
    // Brake drums, a deep channel and an outer ring of lugs.
    for(const z of [-1.2,-5.73]){
      const x=s*.907;
      const wheel=(key,col,start,end,radius,steps)=>g.rod(key,col,[x+s*start,-1.08,z],[x+s*end,-1.08,z],radius,far?12:steps);
      wheel(r,tyre,-.185,.187,.42,26);
      wheel(b,0x727b7b,.187,.193,.251,20);
      wheel(b,iron,.194,.205,.133,10);
      if(!far){
        g.ring(r,black,[x+s*.176,-1.08,z],.327,.021,orient(Y,Math.PI/2),24,5);
        g.ring(b,zinc,[x+s*.19,-1.08,z],.238,.012,orient(Y,Math.PI/2),22,5);
        for(let i=0;i<8;i++) {
          const angle=i*Math.PI/4;
          const hole=(d,off)=>[x+s*off,-1.08+d*Math.sin(angle),z+d*Math.cos(angle)];
          g.rod(r,black,hole(.18,.188),hole(.18,.196),.033,7);
          g.rod(b,zinc,hole(.103,.205),hole(.103,.213),.015,6);
        }
      }
    }
    if(far){
      // One 2-triangle reflector per strip. Keep a little more of the
      // return visible where an upright projects to less than a pixel.
      for(let j=0;j<15;j++){
        const y=-.565+j*.15,x=s*1.127;
        skin(g,b,j%2?0xf5efd7:0xdc3418,[[[x-.032,y-.073,.058],[x+.032,y-.073,.058]],
          [[x-.032,y+.073,.058],[x+.032,y+.073,.058]]]);
      }
      continue;
    }
    for(const y of [-.637,1.604])box(b,zinc,[s*1.184,y,-2.19],[.026,.053,4.322],.003);
    for(let j=0;j<8;j++) {
      const at=-.203-j*.56;
      box(b,0x929892,[s*1.183,.495,at],[.014,2.194,.035],.003);
      box(b,j%2?red:white,[s*1.19,-.502,at],[.01,.047,.424]);
      for(let k=0;k<9;k++)g.rod(b,0x6a716c,[s*1.189,k*.257-.481,at],[s*1.194,k*.257-.481,at],.007,5);
    }
    for(let i=0;i<9;i++) {
      const y=-.327+i*.207;
      box(b,0x44494b,[s*.924,y,.024],[.233,.048,.017],.004);
      box(b,0x999a91,[s*.924,y+.002,.035],[.205,.04,.007],.003);
      g.rod(b,0x747776,[s*.856,y,.041],[s*.996,y,.041],.013,8);
      for(const d of signs)g.rod(b,0x323b3e,[s*(.924+d*.096),y,.037],[s*(.924+d*.096),y,.045],.007,6);
    }
    // Rubber compression stops, edge telltales, screws and warning chevrons.
    for(let j=0;j<15;j++){
      const y=-.565+j*.15;
      box(b,j%2?0xe4dac1:0xb33821,[s*1.12,y,.051],[.031,.142,.006]);
      g.rod(b,0x474e4d,[s*1.163,y,.054],[s*1.163,y,.062],.009,6);
    }
    for(let j=0;j<7;j++){
      const x=s*(.779+j*.04);
      box(b,0xa06a2b,[x,1.58,.092],[.003,.065,.005]);
    }
  }
  if(!far){
    // Lever, hasp and two handles on the roll-up door, keyed by riveted backing plates.
    box(b,iron,[0,-.226,.025],[.234,.196,.013],.004);
    box(b,0x656b69,[0,-.204,.043],[.183,.15,.016],.006);
    g.rod(b,zinc,[0,-.195,.048],[0,-.195,.061],.044,16);
    g.rail(b,iron,[0,-.189,.057],[.347,-.159,.059],.047,.021,.007);
    box(b,zinc,[.301,-.162,.054],[.069,.076,.009],.004);
    box(b,iron,[.306,-.162,.066],[.047,.089,.012],.004);
    g.rod(b,zinc,[.303,-.159,.071],[.303,-.159,.079],.012,8);
    g.rod(b,black,[0,-.197,.06],[0,-.197,.076],.026,8);
    for(const s of signs){
      for(const d of signs)g.rod(b,0x999589,[s*.092,-.201+d*.04,.031],[s*.092,-.201+d*.04,.044],.008,6);
    }
    for(const s of signs){
      const x=s*.543;
      for(const d of signs)g.rod(b,zinc,[x+.091*d,-.397,.019],[x+.091*d,-.397,.055],.012,7);
      g.rod(b,zinc,[x-.094,-.397,.053],[x+.094,-.397,.053],.011,7);
      box(r,black,[s*.548,-.962,.149],[.103,.175,.044],.012);
    }
    // Top screws retain the pressed plate through the lower impact bar.
    for(const x of [-.409,-.169])g.rod(b,iron,[x,-.905,.174],[x,-.905,.181],.008,6);
  }
  box(b,white,[-.288,-.962,.163],[.321,.148,.014],.004);
  // A short cab-over body. The scuttle wraps round below the side window.
  // Leave an actual hole between the screen, the roof pressing and the cowl.
  const paint=0x647a74;
  box(c,paint,[0,-.255,-5.49],[2.157,.812,2.247],.049);
  box(c,0x526966,[0,.927,-5.445],[2.137,.191,2.121],.061);
  box(c,0x455954,[0,.383,-4.488],[2.083,1.14,.25],.041);
  box(r,iron,[0,-.719,-6.49],[2.16,.23,.336],.021);
  box(r,black,[0,-.287,-6.611],[1.153,.53,.038],.011);
  box(r,black,[0,-.802,-5.391],[1.742,.448,1.914],.068);
  const screen=(x,y)=>[x,y,-6.589+.19*(y-.124)+.077*x*x];
  const sideGlass=(s,u,v)=>[s*(1.05-.053*v+.014*Math.sin(u*Math.PI)),.13+v*.73,-6.476+.119*v+u*(1.815-.119*v)];
  const n=far?2:18;
  skin(g,w,0x1b2125,line(far?1:4,v=>line(n,u=>screen(.974*(2*u-1),.127+.729*v))),true);
  for(const s of signs){
    skin(g,w,0x172126,line(far?1:3,v=>line(far?1:9,u=>sideGlass(s,u,v))),s>0);
    g.rail(c,paint,[s*1.005,.07,-6.494],[s*.963,.87,-6.357],.128,.124,far?0:.018);
    box(c,paint,[s*1.008,.45,-4.603],[.123,.852,.25],.019);
    // Cast step and headlight block, ribbed grip and two separate reflectors.
    box(r,tyre,[s*1.012,-.801,-4.815],[.148,.332,.832],.026);
    box(r,black,[s*.795,-.323,-6.593],[.41,.225,.044],.009);
    box(r,black,[s*1.146,.462,-6.274],[.17,.456,.104],.029);
    box(r,0x424446,[s*.49,.346,-4.929],[.552,.741,.181],.059);
    if(far) {
      box(b,0xacc0bc,[s*.781,-.323,-6.626],[.298,.161,.012]);
      continue;
    }
    // Turned-in lower corners. The sill stops at the front wheel, which
    // sits within a felt liner behind the rolled lip of the wheel opening.
    box(c,paint,[s*.941,-.788,-6.344],[.275,.416,.313],.032);
    box(c,paint,[s*.925,-.79,-4.873],[.245,.429,.766],.026);
    box(r,0x171c1c,[s*1.043,-.757,-4.882],[.084,.26,.654],.017);
    for(const y of [-.921,-.697]){
      box(b,0x8b908c,[s*1.047,y,-4.896],[.081,.034,.605],.006);
      for(let j=0;j<11;j++)box(r,tyre,[s*1.067,y+.017,-5.155+.052*j],[.043,.008,.022]);
    }
    for(const z of [-1.2,-5.73]){
      const t=z===-1.2?1.132:1.083;
      const ring=(u,d,x)=>[s*x,-1.08+d*Math.sin(.158+u*2.826),z+d*Math.cos(.158+u*2.826)];
      skin(g,r,0x1c2021,line(1,v=>line(24,u=>ring(u,.452,.725+v*(t-.725)))),s<0);
      skin(g,r,0x373936,line(3,v=>line(24,u=>ring(u,.45+.031*v,t+.006*Math.sin(v*Math.PI)))),s>0);
      if(z===-1.2)box(r,tyre,[s*.907,-1.119,z+.467],[.343,.45,.014],.004);
    }
    // Quarter lights and the two door stampings follow the slightly tapered pillars.
    const bead=(a,d,radius,key=r,mat=black)=>g.rod(key,mat,a,d,radius,6);
    for(const u of [0,.244,1]){
      bead(sideGlass(s,u,0),sideGlass(s,u,1),u===.244?.013:.021);
      bead(sideGlass(s,u,0),sideGlass(s,u,1),u===.244?.007:.012,b,iron);
    }
    for(const v of [0,1]){
      for(let i=0;i<5;i++)bead(sideGlass(s,i/5,v),sideGlass(s,(i+1)/5,v),.018);
    }
    for(const z of [-6.47,-4.683]){
      box(r,black,[s*1.079,-.26,z],[.009,.753,.008]);
      box(c,0x83928c,[s*1.081,-.262,z+.006],[.004,.749,.004]);
    }
    for(const y of [-.562,.095])box(r,tyre,[s*1.079,y,-5.578],[.011,.008,1.79]);
    box(c,0x596e69,[s*1.078,-.419,-5.574],[.018,.039,1.657],.006);
    box(r,black,[s*1.079,-.046,-4.888],[.026,.088,.246],.012);
    box(b,iron,[s*1.086,-.039,-4.884],[.012,.025,.171],.005);
    box(b,0xb16628,[s*1.081,-.277,-6.365],[.012,.052,.115],.003);
    box(r,tyre,[s*1.145,.46,-6.221],[.143,.427,.014],.006);
    box(b,0xa3b4b4,[s*1.145,.46,-6.211],[.132,.401,.009],.004);
    for(const dir of signs){
      const y=.462+dir*.139;
      bead([s*1.016,y,-6.445],[s*1.132,y,-6.293],.015,b,iron);
      box(r,black,[s*1.05,y,-6.383],[.068,.061,.082],.011);
    }
    box(r,0x63625b,[s*.49,.701,-4.929],[.372,.169,.157],.027);
    box(r,0x272d2d,[s*.49,.215,-5.202],[.577,.21,.658],.042);
    for(let i=0;i<3;i++)box(r,0x383936,[s*.49,.372+i*.082,-5.023],[.342,.014,.011]);
    for(const k of [-1,1]){
      const x=s*(.76+k*.087);
      const chrome='truck_chrome';
      skin(g,chrome,0xebece6,[.015,.031,.048,.069].map(d=>line(20,(t,j)=>{
        const a=t*2*Math.PI;
        return [x+Math.cos(a)*d,-.323+Math.sin(a)*d,-6.617-2.84*d*d+(j%2)*.0012];
      })));
      g.ring(chrome,0x929a9a,[x,-.323,-6.628],.071,.004,null,16,5);
      g.rod(b,0xe6d9b2,[x,-.323,-6.618],[x,-.323,-6.624],.014,9);
    }
    for(let i=0;i<5;i++)box(b,0xb56422,[s*(.935+i*.011),-.326,-6.628],[.009,.151,.009]);
    skin(g,w,0x9da7ad,line(3,t=>line(8,u=>[s*.787+.376*(u-.5),-.323+.177*(t-.5),-6.633+.006*(u-.5)**2])),true);
    // Side and roof marker housings, dark while the brake is on the deck.
    box(r,black,[s*.879,.928,-6.51],[.164,.067,.021],.009);
    box(b,0xc36917,[s*.879,.928,-6.523],[.137,.046,.012],.005);
    g.rail(r,0x272c2c,[s*.895,.135,-6.543],[s*.907,.842,-6.404],.024,.026);
    // Split wipers at rest, each blade touching its own curve.
    const x=s*.476, pin=screen(x+.264,.161), blade=screen(x,.226);
    pin[2]-=.021; blade[2]-=.021;
    bead(pin,blade,.011);
    for(let i=0;i<5;i++){
      const pt=q=>{ const p=screen(x+.806*(q-.5),.228-.042*(q-.5));p[2]-=.01;return p; };
      bead(pt(i/5),pt((i+1)/5),.012);
    }
  }
  enamel(g.records.get(w));
  if(!far)spill(g,b,signs.flatMap(s=>[[s*.899,1.58,.086],[s*.659,-.555,.086],[s*.709,-.962,.164]]),.135,.073);
  box(b,0xada897,[-.292,-.718,-6.66],[.321,.147,.007],.003);
  stamp(g,b,-.288,-.962,.172,1,true);
  stamp(g,b,-.292,-.718,-6.666,-1,true);
  if(far){enamel(g.records.get(c));return;}
  for(const y of [.144,.831])for(let j=-9;j<9;j++){
    g.rod(r,black,screen(j*.107,y),screen((j+1)*.107,y),.018,6);
  }
  box(r,0x262a2a,[0,.19,-6.129],[1.848,.21,.594],.036);
  g.rod(r,tyre,[.499,.163,-6.15],[.499,.345,-5.777],.042,10);
  g.ring(r,black,[.499,.345,-5.777],.215,.023,orient(X,-.845),24,6);
  box(r,iron,[.499,.343,-5.777],[.246,.082,.063],.013);
  box(r,tyre,[0,.742,-6.156],[.241,.086,.054],.019);
  for(let i=0;i<8;i++){
    const y=-.503+i*.063;
    box(b,iron,[0,y,-6.636],[1.102,.024,.017],.004,orient(X,-.15));
    box(b,0x767674,[0,y+.009,-6.644],[1.089,.005,.004]);
  }
  for(let i=-5;i<=5;i++)box(r,0x303433,[i*.093,-.282,-6.63],[.012,.465,.011]);
  box(r,black,[0,-.718,-6.655],[.86,.124,.01],.004);
  box(c,0x586b65,[0,.085,-6.612],[1.867,.043,.017],.007);
  box(r,0x262726,[0,.054,-6.614],[1.855,.012,.008]);
  enamel(g.records.get(c));
}

// Keep the same joint origins, lengths and travel in the mirror and at street distance.
export function distantElevator(g) {
  const p='deck_steel', l='links_steel', a='barrel_steel', b='rod_steel';
  g.box(p,0x797f7d,[0,-.421,.681],[1.676,.142,1.002]);
  g.box(p,0x797f7d,[0,-.421,1.391],[2.344,.142,.418]);
  g.box(p,black,[0,-.421,1.599],[2.337,.136,.011]);
  chevrons(g,p);
  for(const s of signs) {
    g.box(p,yellow,[s*.795,-.349,.683],[.073,.007,.979]);
    g.box(p,yellow,[s*1.126,-.349,1.348],[.077,.007,.333]);
    marker(g,p,'deck_emitter',[s*1.068,-.422,1.622],.108,.059,true,s<0);
    const x=s*1.092, q=s*.919, length=Math.hypot(1.28,.475);
    g.box(l,iron,[x,0,length*.5],[.116,.107,length]);
    g.rod(p,zinc,[s*.821,-.46,1.096],[s*1.092,-.46,1.096],.039,6);
    g.rod(p,zinc,[s*.821,-.52,.9],[s*.919,-.52,.9],.03,6);
    g.rod(a,iron,[q,0,0],[q,0,.692],.056,7);
    g.rod(b,zinc,[q,0,-.65],[q,0,0],.032,7);
  }
}
