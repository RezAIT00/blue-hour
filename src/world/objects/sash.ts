import { BoxGeometry, CylinderGeometry, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter,
  PlaneGeometry, RGBAFormat, SphereGeometry, TorusGeometry } from 'three';
import { spun } from './lantern';
import { Paint } from './shop';

const pine=0x593f2c, ash=0xc19060, walnut=0x684130, tin=0x85765d, iron=0x3d3930,
  black=0x191919, lacquer=0x24352e, brass=0xd4a65f, ivory=0xe5d3af;

// Unit sash, local +Z faces the street. The stone sill is y = 0.
// Enough depth to meet the darkest pane of the cast iron houses.
export function raisedSash() {
  const p=new Paint();
  for (const s of [-1,1]) {
    p.box(iron,s*.472,.5,-.256,.054,1,.4);
    p.box(lacquer,s*.477,.516,-.05,.049,1.039,.082,.006);
    p.box(tin,s*.446,.52,-.022,.013,1,.012,.002);
    p.box(black,s*.436,.5,-.108,.012,1,.035);
    p.box(walnut,s*.457,.508,.005,.013,1.014,.024,.004);
    p.box(pine,s*.425,.962,-.013,.035,.068,.052,.006);
    p.add(new CylinderGeometry(.019,.019,.059,12).rotateZ(Math.PI/2)
      .translate(s*.431,.954,.006),tin);
  }
  p.box(pine,0,.996,-.24,.9,.022,.411);
  p.box(lacquer,0,1,-.048,.96,.066,.09,.006);
  p.box(tin,0,.977,.002,.96,.013,.017,.002);
  // The meeting rail and a brass sash pull.
  p.box(walnut,0,1.034,-.073,.938,.052,.063,.006);
  p.box(ash,0,1.055,-.034,.941,.012,.017,.003);
  p.box(brass,0,1.032,-.035,.127,.022,.015,.003);
  p.box(tin,0,1.038,-.025,.135,.013,.017,.003);
  p.box(black,0,.009,-.121,.94,.021,.46);
  // Cord and spindle.
  p.box(tin,-.424,.695,.003,.0032,.496,.003);
  p.add(spun([[.006,.426],[.011,.429],[.005,.447],[.004,.451]],8).translate(-.424,0,.003),brass);
  return p.end();
}

export function tray(kind=0) {
  const p=new Paint(), edge=[lacquer,0x344c3e,0x934c25,0x2a3941][kind];
  const ashBoards=[0x78563a,0x97714a,0x8c6140,0xa67348,0x97613e];
  const oakBoards=[0x513e32,0x704a2f,0x704737,0x5d4836,0x764a35];
  const boards=kind%2===0?ashBoards:oakBoards;
  p.box(iron,0,-.041,.019,.9,.04,.143,.004);
  p.box(black,0,-.024,.024,.944,.011,.167,.003);
  // Eight strips of mismatched ash, a rub rail and two hinge knuckles.
  p.box(iron,0,-.005,.108,.961,.035,.784,.005);
  for (let i=0;i<8;i++) {
    const x=(i-3.5)*.114;
    p.box(boards[(i+kind)%5],x,.014,.095,.112,.022,.762,.003);
    for (const z of [.045,.433]) {
      p.add(new CylinderGeometry(.005,.005,.003,8).translate(x,.026,z),tin);
    }
    for (let j=0;j<6;j++) {
      const k=19*i+7*j+kind*29;
      p.box(j%2?0x986e4e:0x644630,x+.046*Math.sin(k),.0251,.225+.145*Math.cos(k),
        .0008+.0012*Math.sin(k+1)**2,.00023,.031+.144*Math.sin(k)**2);
    }
  }
  p.box(iron,0,.008,.491,.996,.073,.036,.005);
  p.box(tin,0,.044,.492,.999,.006,.034,.002);
  p.box(kind>1?tin:brass,0,.012,.51,.19+kind*.031,.044,.007,.003);
  for (const s of [-1,1]) {
    p.box(edge,s*.477,.007,.171,.039,.075,.654,.006);
    p.add(new CylinderGeometry(.006,.006,.303,6).rotateZ(Math.PI/2)
      .translate(s*.3,-.016,.073),tin);
    p.add(new CylinderGeometry(.029,.029,.132,14).rotateZ(Math.PI/2)
      .translate(.338*s,.004,.083),iron);
    p.add(new CylinderGeometry(.006,.007,.006,12).rotateX(Math.PI/2)
      .translate(s*.075,.012,.515),tin);
    p.add(new BoxGeometry(.009,.0013,.001).rotateZ(s*.76).translate(s*.075,.012,.518),black);
    for(let i=-2;i<=2;i++){
      p.add(new CylinderGeometry(.0034,.0034,.024,10).rotateZ(Math.PI/2)
        .translate(.338*s+.026*i,.032,.083),i%2===0?tin:brass);
    }
    for(const j of [0,1]) {
      const y=j?.035:.374, z=j?.451:.023;
      p.add(new CylinderGeometry(.019,.019,.042,12).rotateZ(Math.PI/2)
        .translate(.469*s,y,z),brass);
    }
    p.add(new BoxGeometry(.012,.022,.549).rotateX(.67).translate(.473*s,.205,.237),tin);
    p.add(new BoxGeometry(.014,.004,.544).rotateX(.67).translate(.473*s,.212,.244),brass);
  }
  return p.end();
}
export function blind(kind=0) {
  const p=new Paint(), canvas=[0xd2bd97,0xb3b899,0xd9b891,0xadb2b1][kind];
  const binding=[0x955b3a,0x49573d,0x923e2f,0x34445a][kind];
  // Canvas bows gently between two tapes. Y scale follows the drop.
  const sheet=new PlaneGeometry(.863,1,16,7).translate(0,-.5,0);
  const a=sheet.getAttribute('position');
  for (let i=0;i<a.count;i++) {
    const x=a.getX(i), y=a.getY(i);
    a.setZ(i,(Math.cos(20*x)+.36*Math.sin(y*17+x*3))*.003);
  }
  sheet.computeVertexNormals();
  p.add(sheet,canvas);
  for (const s of [-1,1]) {
    p.box(binding,.391*s,-.5,.005,.017,1,.004);
    if (kind%2) p.box(binding,.371*s,-.5,.005,.005,1,.004);
  }
  if (kind>1) {
    p.box(binding,0,-.942,.009,.852,.018,.002);
    p.box(binding,0,-.971,.009,.852,.007,.002);
  }
  return p.end();
}
export function roller() {
  const p=new Paint();
  p.add(new CylinderGeometry(.036,.036,.842,20).rotateZ(Math.PI/2),ivory);
  for (const s of [-1,1]) {
    p.add(new CylinderGeometry(.0365,.0365,.021,20).rotateZ(Math.PI/2).translate(s*.391,0,0),walnut);
    p.add(new CylinderGeometry(.032,.032,.008,16).rotateZ(Math.PI/2).translate(s*.424,0,0),brass);
  }
  return p.end();
}
export function hem() {
  const p=new Paint();
  p.box(pine,0,0,0,.865,.022,.02,.004);
  p.box(ash,0,.009,.004,.865,.009,.02,.003);
  p.add(new TorusGeometry(.021,.003,5,12).translate(0,-.019,.005),brass);
  return p.end();
}

export function parcel() {
  // Same size, orientation and tie positions as the flying bundle. The
  // contact patch beneath the seam moves with the parcel on arrival.
  const p=new Paint(), string=0xf4ead2, label=0xf1ead8;
  p.box(0xd9b57f,0,0,0,.34,.13,.24,.007);
  for (const s of [-1,1]) {
    p.box(0xb98f58,s*.1706,-.013,0,.0016,.0806,.2256);
    p.box(string,0,s*.0672,.012,.3528,.0064,.0064);
    p.box(string,s*.1732,0,.012,.0064,.1428,.0064);
    p.box(string,-.02,s*.0679,0,.0064,.0064,.2528);
    p.box(string,-.02,0,s*.1232,.0064,.1428,.0064);
    p.add(new BoxGeometry(.052,.0045,.007).rotateY(s*.6+.3)
      .translate(-.02+s*.02,.076,.012-s*.008),string);
  }
  p.box(string,-.02,.074,.012,.018,.013,.015,.004);
  p.box(label,.082,.0658,-.052,.086,.0014,.058);
  for(let j=0;j<3;j++) p.box(black,.084-j*.004,.0669,-.066+j*.014,[.058,.066,.04][j],.0008,.0036);
  p.box(0x322217,0,-.064,0,.351,.003,.25,.001);
  return p.end();
}

/** A shallow room between the existing dark pane and the blind. Actual
 * furniture, so that the edge of a shelf uncovers its contents in a pass. */
export function interior(kind:number) {
  const p=new Paint();
  const wood=[pine,walnut,0x405048][kind], side=kind===1?-1:1;
  const ink=[0x663e30,0x6f7849,0x354847,0xcc9d66,0x864b2f,0xf2d4a0];
  p.box(wood,0,.909,.074,.9,.026,.162);
  p.box(ash,0,.891,.013,.9,.012,.025);
  p.box(pine,0,.03,.091,.91,.031,.18);
  for(let i=0;i<6;i++) p.box(i%2?0x896345:wood,(i-2.5)*.15,.047,.091,.149,.008,.18);
  p.box(wood,0,.075,.009,.91,.053,.024);
  p.box(ash,0,.106,.009,.91,.009,.026);
  for (let i=0;i<=6;i++) p.box(wood,(i-3)*.144,.21,.003,.011,.212,.008);
  p.box(wood,0,.314,.008,.91,.017,.018,.003);
  p.box(ash,0,.323,.013,.91,.005,.021);
  p.box(wood,.07*side,.218,.109,.74,.035,.131,.005);
  p.box(ash,.07*side,.228,.175,.74,.007,.006);
  for(const s of [-1,1]) p.box(wood,.07*side+s*.292,.129,.135,.041,.166,.042,.004);
  for (let k=0;k<(kind===2?2:1);k++) {
    const y=.547+.184*k;
    p.box(wood,.268*side,y,.046,.295,.014,.082,.003);
    for(const s of [-1,1]) p.box(wood,.268*side+.089*s,y-.018,.023,.012,.034,.034);
    // Short books in pairs, one book leaning in the remaining space. A
    // spine sits proud of the boards. Leave the pages visible at the head.
    let edge=.162;
    for(let i=0;i<8;i++) {
      const seed=17*i+kind*6+k;
      const h=.075+.057*Math.sin(seed)**2, w=.022+.005*Math.sin(seed+5);
      const x=(edge+w/2)*side, z=.067+.008*Math.cos(seed), cover=ink[(i+kind+k)%6];
      const lean=i===7?.246*side:0;
      const volume=(a:number,b:number,c:number,dx:number,dy:number,dz:number,dye:number)=>{
        p.add(new BoxGeometry(a,b,c).translate(dx,dy,dz).rotateZ(lean)
          .translate(x+(i===7?h*.241*side:0),y+.007+Math.abs(lean)*w*.5,z),dye);
      };
      volume(w-.004,h-.004,.049,0,h*.5,-.024,0xb69363);
      for(const s of [-1,1])volume(.002,h,.051,s*(w-.002)*.5,h*.5,-.025,cover);
      const spine=new CylinderGeometry(w*.5,w*.5,h,10).scale(1,1,.42);
      p.add(spine.translate(0,h*.5,0).rotateZ(lean)
        .translate(x+(i===7?h*.241*side:0),y+.007+Math.abs(lean)*w*.5,z),cover);
      volume(w*.79,.006,.002,0,h*.69,w*.194,(i+k)%3===1?pine:ash);
      for(const at of [.016,.021])volume(w*.85,.0017,.002,0,at,w*.186,brass);
      edge+=w+.0012;
    }
  }
  if (kind===0) {
    p.add(spun([[0,.235],[.041,.235],[.042,.239],[.046,.247],[.047,.261],[.046,.272],
      [.041,.287],[.03,.303],[.021,.313],[.016,.324],[.015,.334],[.015,.355],
      [.02,.359],[.021,.361],[.021,.364],[.017,.365],[.013,.358],[.013,.324]],28)
      .translate(.18,0,.122),ivory);
    for(const y of [.255,.261,.263]) {
      p.add(new CylinderGeometry(.0476,.0476,.0015,24).translate(.18,y,.122),0x3a4968);
    }
    for(const [centre,r] of [[.18,.045],[.302,.033]]) {
      p.add(new CylinderGeometry(r,r*1.13,.0015,20).translate(centre,.2358,.119),0x43291d);
    }
    p.add(spun([[.029,.236],[.033,.292],[.035,.296],[.031,.296],[.031,.283]],24).translate(.302,0,.116),0x728775);
    p.add(new CylinderGeometry(.031,.031,.001,16).translate(.302,.284,.116),walnut);
    p.add(new TorusGeometry(.018,.004,6,16).translate(.333,.267,.116),0x728775);
  } else if (kind===1) {
    for(let i=0;i<4;i++) p.add(new BoxGeometry(.18,.027,.105).rotateY(.12*Math.sin(i*8))
      .translate(-.23,.25+i*.029,.104),ink[i+1]);
    p.add(spun([[.043,.235],[.044,.291],[.042,.295],[.038,.295],[.037,.281]],16).translate(-.04,0,.106),ivory);
    p.add(new CylinderGeometry(.037,.037,.002,16).translate(-.04,.282,.106),pine);
    p.add(new TorusGeometry(.021,.004,6,14).translate(.001,.268,.106),ivory);
  } else {
    for(let i=0;i<3;i++) p.add(spun([[.02,.236],[.024,.24],[.024,.344],[.011,.37],[.011,.422]],
      10).translate(.078+i*.067,0,.119),ink[i]);
  }
  // Scuffed rail, bent hanger, a heavy coat with a folded collar and sleeves.
  const x=-.293*side;
  p.box(wood,x,.802,.014,.267,.032,.023,.003);
  p.add(new TorusGeometry(.018,.0028,5,12).translate(x,.792,.048),tin);
  p.add(new CylinderGeometry(.003,.003,.038,7).rotateX(-.39).translate(x,.761,.058),tin);
  p.add(new CylinderGeometry(.009,.009,.044,8).rotateX(Math.PI/2).translate(x,.804,.034),tin);
  // Both nap and hanging folds run down from the shoulders. The narrow
  // pleats near the hem are a little deeper on the side away from the wall.
  const cloth=[0x905337,0x3c4d57,0x687f61][kind], seam=[0x694334,0x233641,0x465340][kind];
  const body=spun([[0,.347],[.085,.347],[.092,.349],[.093,.354],[.089,.411],
    [.084,.478],[.072,.557],[.076,.62],[.08,.699],[.074,.724],[.049,.737],[.023,.742],[0,.742]],32);
  const v=body.getAttribute('position');
  for(let i=0;i<v.count;i++){
    const theta=body.getAttribute('uv').getX(i)*Math.PI*2, y=v.getY(i);
    const d=.75-y, pleat=.83*Math.sin(theta*8+d*2)+.54*Math.cos(theta*5-d*4);
    v.setXYZ(i,x+v.getX(i)*(1+.19*d*pleat)+.011*d,
      y+.018*d*pleat,.071+v.getZ(i)*(.4+.14*d+.14*d*pleat));
  }
  body.computeVertexNormals();
  p.add(body,cloth);
  // Hanger, gathered sleeves with turned cuffs and a welt pocket each side.
  for(const s of [-1,1]) {
    const sleeve=spun([[0,.429],[.021,.429],[.022,.44],[.023,.45],[.021,.475],
      [.025,.509],[.023,.553],[.028,.558],[.027,.564],[.033,.571],[.028,.579],
      [.032,.622],[.033,.683],[.031,.713],[.020,.726],[0,.728]],12);
    const points=sleeve.getAttribute('position');
    for(let i=0;i<points.count;i++){
      const y=points.getY(i), q=(y-.429)/.299;
      const bend=Math.sin(q*Math.PI);
      points.setXYZ(i,x+points.getX(i)+s*(.092+.019*bend-.024*q*q),
        y+s*.004*(1-q),.081+points.getZ(i)+.014*(1-q));
    }
    sleeve.computeVertexNormals();
    p.add(sleeve,cloth);
    p.add(new CylinderGeometry(.023,.021,.018,12).rotateZ(.083*s)
      .translate(x+.094*s,.437+.004*s,.096),seam);
    p.add(new BoxGeometry(.011,.055,.007).rotateZ(-.41*s).translate(x+.049*s,.479,.104),seam);
    p.add(new BoxGeometry(.006,.055,.006).rotateZ(-.41*s).translate(x+.049*s,.482,.107),cloth);
    p.add(new BoxGeometry(.03,.108,.013).rotateZ(-.55*s).translate(x+.025*s,.693,.106),seam);
    p.add(new BoxGeometry(.025,.05,.014).rotateZ(-.86*s).translate(x+.028*s,.728,.112),cloth);
    p.add(new BoxGeometry(.011,.099,.013).rotateZ(-1.18*s).translate(x+.044*s,.735,.066),ash);
  }
  p.add(new BoxGeometry(.008,.304,.008).rotateX(-.061).translate(x-.007,.501,.108),seam);
  for(let i=0;i<4;i++) {
    const z=.107+i*.0032;
    p.add(new CylinderGeometry(.006,.006,.004,12).rotateX(Math.PI/2).translate(x,.641-i*.054,z),brass);
    p.add(new CylinderGeometry(.004,.004,.002,9).rotateX(Math.PI/2).translate(x,.641-i*.054,z+.002),black);
  }
  // Pendant lamp. Light sits below the rolled rim.
  p.add(new CylinderGeometry(.003,.003,.25,6).translate(-.052,.875,.108),black);
  p.add(new CylinderGeometry(.017,.017,.05,10).translate(-.052,.754,.108),tin);
  p.add(spun([[.101,.687],[.103,.694],[.083,.699],[.033,.749],[.022,.75]],18)
    .scale(1,1,.61).translate(-.052,0,.108),[0x8f623a,0xc09b5e,0x32453a][kind]);
  p.add(new TorusGeometry(.101,.0028,5,18).rotateX(Math.PI/2).scale(1,1,.61).translate(-.052,.688,.108),brass);
  return p.end();
}
export function bulb() { return new SphereGeometry(.025,14,10).scale(1,1.4,1).translate(-.052,.677,.108); }
export function backdrop(kind:number) {
  const panel=new PlaneGeometry(.898,1).translate(0,.50,0);
  const uv=panel.getAttribute('uv');
  for(let i=0;i<uv.count;i++) uv.setX(i,(kind+.008+.984*uv.getX(i))/3);
  return panel;
}

// These two small intensity maps are calculated once. The backdrop has a pool
// of light under the hanging shade, falloff to the jambs, and plaster speckle.
export function luminousMap(globe:boolean) {
  const w=globe?128:432,h=globe?128:176,pixels=new Uint16Array(w*h*4);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const kind=Math.floor(x/144), u=((x%144)+.5)/(globe?w:144), v=(y+.5)/h;
    const i=(y*w+x)*4;
    const hash=Math.sin((x+1)*28.319+(y+1)*19.145)*34636.71;
    const grain=hash-Math.floor(hash)-.5;
    let r,g,b;
    if (globe) {
      // Frost turns to amber above the burner and catches narrow flutes.
      const angle=2*Math.PI*(u+.036+.006*Math.sin(v*16));
      const flare=Math.cos(angle)**2;
      const ridge=Math.sin(u*15.708+v*.12+.03*Math.cos(13*v))**160;
      const width=15+142*Math.max(0,v-.22);
      const wick=Math.exp(-(((v-.274)/(v>.274?.128:.069))**2))*flare**width;
      const frost=.016+.07*Math.exp(-32*(v-.29)**2)*(.09+flare**3);
      const heat=(.0015+frost*Math.exp(-6.8*(v-.387)**2)+wick)*(.996+.028*grain);
      r=heat+.0034*ridge;
      g=(.247+.13*wick)*heat+.0031*ridge;
      b=(.028+.082*wick)*heat+.0024*ridge;
    } else {
      // One atlas for the three rooms. Evaluate the pool of light, and soft
      // shadows from the shelves, coat on its hook and the edge of the table.
      const side=kind===1?-1:1, a=(u-.5)*.898;
      const dx=a+.052,dy=v-.623;
      const cone=1/(1+Math.exp(70*(v-.693+Math.abs(dx)*.41)));
      let level=.125+(.12+.81*cone)/(1+dx*dx*33+dy*dy*29);
      const cx=(a+.31*side)/.132,cy=(v-.543)/.253;
      const hookShadow=1/(1+.52*cx**6+1.2*cy**10);
      level*=1-.94*hookShadow;
      const spill=(a-side*.293)/.19;
      for(let j=0;j<(kind===2?2:1);j++) {
        const shelf=(v-.536-.184*j)/.06;
        level*=1-.95/(1+spill**8+shelf**4);
      }
      const foot=(a-.074*side)/.403;
      level*=1-.86/(1+foot**12+Math.exp((v-.222)*82));
      const edge=Math.min(u,1-u,v,1-v);
      level*=.97-.78*Math.exp(-21*edge);
      if (v<.317) level*=.42+.15*Math.sin(28*a)**6;
      r=level*(1+.05*grain+.009*Math.sin(u*140));
      g=r*(.30+.187*level);
      b=r*(.089+.089*level);
    }
    pixels[i]=DataUtils.toHalfFloat(r);
    pixels[i+1]=DataUtils.toHalfFloat(g);
    pixels[i+2]=DataUtils.toHalfFloat(b);
    pixels[i+3]=0x3c00;
  }
  const map=new DataTexture(pixels,w,h,RGBAFormat,HalfFloatType);
  map.generateMipmaps=true;
  map.minFilter=LinearMipmapLinearFilter;
  map.magFilter=LinearFilter;
  map.needsUpdate=true;
  return map;
}
