// The carrier has four shrouded impellers, a split injection moulding with a
// compression seal and two captive webbing loops. Local zero = belly interface.
import { orient, signs, X, Y, Z } from './geometry.mjs';
import { skin, line } from './coach.mjs';
import { marker, spill } from './marker.mjs';
const carbon=0x242b2d,black=0x111718, grey=0x697778, zinc=0x9eabaa, carton=0xe6ddbd;
const up=orient(X,Math.PI/2);
export function carrier(g,far=false) {
  const pre=far?'airframe_':'carrier_';
  const b=pre+'steel', f=pre+'emitter', p=pre+'plastic', web=pre+'webbing';
  const box=(key,color,at,size,round=0,rot=null)=>g.box(key,color,at,size,rot,far?0:round);
  // Ceramic white on the upper fairing and on the outer guards. The
  // charcoal crash rail separates these from the pale carton underneath.
  const hull=0xd6d5c5;
  box(p,hull,[0,.079,0],far?[.559,.278,.707]:[.564,.285,.716],.061);
  box(b,black,[0,.034,0],far?[.576,.072,.725]:[.58,.077,.731],.028);
  box(p,0x263132,[0,.081,0],[.572,.021,.72],.01);
  box(p,0xd0c9b6,[0,.121,.016],[.558,.161,.671],.056);
  // White-faced fluting, folded onto its kraft backing under the tape.
  box(p,carton,[0,-.17,0],[.523,.236,.559],.009);
  if(!far){
    // Recessed battery cartridge, keyed pull catches and pliant seal. A
    // shallow ledge carries water away from the exposed keeper screws.
    box(b,black,[0,.221,-.029],[.362,.008,.431],.004);
    box(p,0x5a6765,[0,.224,-.029],[.351,.009,.421],.004);
    box(p,0x374848,[0,.228,-.029],[.333,.005,.406],.002);
    box(b,0x151d1f,[.002,.231,-.132],[.213,.004,.092],.002);
    for(let k=0;k<8;k++){
      const z=-.165+.009*k;
      box(b,0x5a6461,[.003,.233,z],[.196,.004,.004],.001,orient(X,-.24));
    }
    box(b,0x1a2627,[0,.23,.096],[.158,.003,.061]);
    box(b,0x646c6b,[0,.233,.094],[.134,.006,.024],.002);
    box(p,0xd38c34,[-.059,.232,-.013],[.12,.004,.064],.002);
    for(let i=0;i<4;i++)box(p,carbon,[-.1+i*.028,.235,-.013],[.016,.002,.047],0,orient(Y,.322));
    box(p,0xc2bfad,[.068,.233,-.013],[.093,.003,.061]);
    for(let j=0;j<6;j++)box(p,carbon,[.063,.235,-.034+j*.007],[j===0?.065:.047,.001,j===0?.004:.002]);
    for(const s of signs) {
      box(b,black,[.18*s,.224,-.018],[.041,.009,.105],.004);
      box(b,0x797f7b,[.18*s,.23,-.017],[.028,.008,.087],.003);
      box(p,0xcc5c21,[.18*s,.234,.017],[.023,.004,.012]);
      for(const d of signs) {
        const x=s*.157, z=d*.186-.028;
        g.rod(b,0x878a83,[x,.23,z],[x,.234,z],.008,10);
        g.rod(b,black,[x,.233,z],[x,.235,z],.004,6);
        const at=s*.223;
        box(b,0x253135,[at,.221,.145*d],[.039,.004,.158],.002);
        for(let j=0;j<6;j++)box(p,0x495756,[at,.224,.145*d-.064+j*.025],[.032,.004,.008],.002);
      }
      g.rail(b,0x1b2629,[s*.193,.224,.257],[s*.228,.224,.287],.008,.008);
    }
    for(let i=0;i<5;i++)box(p,i<4?0xe0c28f:carbon,[.058-i*.029,.223,.257],[.019,.003,.012]);
    for(const s of signs){
      box(p,0xd3c8a8,[s*.129,-.288,0],[.253,.004,.534],.002);
      box(b,black,[s*.197,-.058,0],[.127,.017,.525],.006);
      for(const d of signs){
        const z=.244*d;
        box(b,0x424c47,[s*.241,-.083,z],[.049,.068,.065],.004);
        g.rod(b,zinc,[s*.261,-.075,z],[s*.27,-.075,z],.009,6);
      }
    }
    box(p,0xc79664,[0,-.29,0],[.056,.004,.548]);
    for(const d of signs){
      box(p,0xb99968,[0,-.175,d*.279],[.052,.234,.003]);
      box(p,0xf8f4dc,[-.038,-.168,.281*d],[.129,.075,.002]);
      for(let i=0;i<17;i++){
        const x=-.09+i*.0032;
        box(p,0x302c23,[x,-.182,d*.283],[i%3===0?.002:.001,.022,.001]);
      }
      for(let i=0;i<4;i++)box(p,0x393832,[-.056-i*.004,-.142-i*.006,d*.283],[.073-i*.008,.002,.001]);
      box(p,0x2c3637,[.009,-.163,d*.283],[.015,.028,.001]);
    }
  }
  for(const s of signs){
    // The straps cross both folds and lock in a saddle just under the shell.
    const x=.16*s;
    box(web,0xb14d1c,[x,-.292,0],[.042,.005,.562]);
    for(const d of signs){
      box(web,0xc5531d,[x,-.172,.281*d],[.042,.239,.005]);
      if(!far){
        box(b,0x65706d,[x,-.101,.284*d],[.054,.035,.009],.003);
        box(web,0x792c13,[x,-.103,.289*d],[.036,.022,.003]);
        for(const t of signs)box(web,0xde9e61,[x+t*.015,-.173,.284*d],[.0018,.222,.001]);
      }
    }
  }
  for(const d of signs){
    box(b,black,[0,-.274,d*.283],[.505,.043,.01],.004);
    box(b,black,[0,.187,d*.347],[.504,.053,.024],.008);
    // Three separately gasketed pods. Dark breaks still span about two
    // pixels at 40 m, so a distant marker cannot become a continuous line.
    for(const x of [-.18,0,.18]){
      // A far optic covers its reflector too. Keep the lower seal inside
      // the crash rail and separate the three lamps even against brick.
      const width=(x===0?.049:.079)*(far?1.25:1);
      marker(g,b,f,[x,far?-.269:-.273,d*.292],width,far?.032:.021,far,x>0);
      marker(g,b,f,[x,.189,d*.365],width,far?.037:.024,far);
    }
    if(!far){
      // Recessed paired stereo sensors and a shuttered service grille.
      for(const s of signs){
        const x=s*.163;
        g.rod(b,black,[x,.115,d*.34],[x,.115,d*.362],.046,16);
        g.rod(b,0x203339,[x,.115,d*.363],[x,.115,d*.369],.029,14);
        g.ring(b,zinc,[x,.115,d*.364],.035,.003,null,16,4);
        g.rod(b,0x788f96,[x-.009,.122,d*.37],[x-.009,.122,d*.371],.007,6);
      }
      for(let i=-4;i<=4;i++)box(b,black,[i*.019,.119,.362*d],[.01,.052,.007],.002,orient(Z,-.303));
      for(const x of [-.239,-.098,.098,.239])g.rod(b,zinc,[x,.036,d*.363],[x,.036,d*.371],.007,6);
    }
  }
  for(const s of signs)for(const d of signs){
    const x=s*.505,z=d*.361;
    g.rod(b,0xc4c3b6,[s*.245,.064,d*.223],[x,.074,z],.031,far?6:10);
    const shell=(y,r)=>line(far?14:28,t=>[x+Math.cos(t*2*Math.PI)*r,y,z+Math.sin(t*2*Math.PI)*r]);
    const sections=far?[[.081,.215],[.081,.257],[.171,.257],[.171,.215],[.081,.215]]:
      [[.078,.214],[.075,.237],[.078,.25],[.086,.258],[.095,.258],[.098,.254],
       [.156,.254],[.163,.267],[.173,.263],[.177,.221],[.171,.211],[.078,.214]];
    // The dark rubber lip is continuous across the intakes. White enamel
    // wraps each guard below it, with amber cast by the three side optics.
    skin(g,b,carbon,sections.map(([y,r])=>shell(y,r)),true,(q,n,c)=>{
      const dx=q.x-x,dz=q.z-z,radial=Math.hypot(dx,dz);
      if(radial<.221||q.y>.169&&!far)return;
      c.setHex(radial<.239?0x919288:0xd8d8cc);
      const edge=Math.cos(Math.atan2(dx,dz)*3)*.035;
      c.multiplyScalar(.85+.14*n.y+edge);
    });
    g.rod(b,0x525d5c,[x,.057,z],[x,.204,z],.052,far?8:14);
    if(!far){
      for(const yy of [.102,.116,.19])g.ring(b,zinc,[x,yy,z],.052,.003,up,14,4);
      for(const j of [0,1,2]){
        const phi=j*2*Math.PI/3+s*.34;
        g.rail(b,0x3c4241,[x,.098,z],[x+.223*Math.cos(phi),.098,z+.223*Math.sin(phi)],.019,.013);
      }
      for(const y of [.096,.156])g.ring(p,0xa99053,[x,y,z],.255,.0031,up,27,4);
      g.ring(p,0x212726,[x,.169,z],.219,.0046,up,24,4);
    }
    g.rod(f,0xe2b16b,[x,.202,z],[x,.218,z],.021,far?6:10,.014);
    // Three recessed optics in the guard, divided by the rubber ribs.
    for(const az of [-.39,0,.39]){
      skin(g,f,0xffffff,[-1,0,1].map(k=>line(far?2:6,t=>{
        const a=az+(t-.5)*(far?.302:.244);
        const r=.26+.002*(1-k*k)*Math.sin(Math.PI*t);
        return [x+s*r*Math.sin(a),.126+(far?.019:.0094)*k,z+d*r*Math.cos(a)];
      })),s*d<0,(_p,_n,c,[u,v])=>{
        const beam=Math.exp(-(((u-.5)*3.6)**2+((v-.5)*4.3)**2));
        c.setRGB(.178+.795*beam,.072+.712*beam,.011+.47*beam);
      });
    }
  }
  const pods=signs.flatMap(d=>[[0,.188,d*.365],[0,-.273,d*.292]]);
  spill(g,b,pods,.276,.039);
  spill(g,p,pods,.276,.052);
  spill(g,b,signs.flatMap(s=>signs.map(d=>[.505*s,.126,d*.619])),.165,.036);
}
export function fan(g){
  // Twisted, tapered three-blade rotor. The disk swept by the tips is inside the guard.
  for(let j=0;j<3;j++){
    const a=2*Math.PI*j/3;
    const path=[.031,.05,.097,.154,.192,.201];
    skin(g,'prop_steel',0x646c69,path.map((r,i)=>line(3,t=>{
      const tmp=[.012,.021,.027,.021,.012,.004][i];
      const z=t*tmp*2-tmp+.015*(r/.21)**2;
      return [r*Math.cos(a)-z*Math.sin(a),(.62-t)*tmp*.63+.002*Math.sin(t*Math.PI),
        r*Math.sin(a)+z*Math.cos(a)];
    })));
  }
}
