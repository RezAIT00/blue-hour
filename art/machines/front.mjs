import {line,mix,skin} from './coach.mjs';
import {signs} from './geometry.mjs';

// The edge of the pressing, the lens, the gasket and the headlamp carrier
// share a set of stations. Positive depth runs forwards from the end panel.
// Using local face coordinates makes the outer cell turn into the wing
// rather than leaving a rectangular box sitting outside a rounded corner.
export function face(g,{P,R,S,W,white,deck,zMin,width,estate,far,roll}) {
  const patch=skin.bind(null,g), black=0x141617, seal=0x242525;
  const a=-zMin;
  const curve=x=>.031-.019*(x/.647)**2;
  const cross=(n,f)=>line(n,t=>f(t*2-1));
  const lip=(k,extra,drop)=>{
    const [x,y,z]=deck(zMin,k);
    const taper=1-.887*Math.max(0,(Math.abs(k)-.845)/.155)**1.4;
    return [x,y-drop,z-curve(x)*extra*taper];
  };
  const lipY=deck(zMin,0)[1];
  const bent=far?[[0,0],[1,.009],[1,.03]]:[[0,0],[.73,.003],[.967,.008],[1,.013],[1,.022],[.88,.026]];
  patch(P,white,bent.map(([e,d])=>cross(far?8:22,k=>lip(k,e,d))));
  patch(R,black,[.025,.035].map(drop=>cross(far?8:20,k=>lip(k,.9,drop))));
  // The headlamp shoulders and the hood are separated by a real return.
  if(!far){
    for(const s of signs){
      const rail=k=>lip(s*k,1,.028);
      roll(R,black,[deck(zMin,s*.845),lip(s*.845,.78,.004),rail(.845)],.0032,5);
    }
  }

  // Shadowed radiator with a deep return. The slats stand clear of the
  // black bed, with supports behind them that catch the sky at grazing angles.
  const gy=estate?.604:.597, gh=estate?.169:.182, gw=estate?.354:.338;
  const point=(k,t,d)=>[k*(gw+.019*t),gy+t*gh*.5,zMin-.0068-d+.003*k*k];
  const grille=(t,d,scale=1)=>cross(far?3:8,k=>point(k*scale,t,d));
  patch(R,black,[grille(-1,0),grille(1,0)],true);
  for(const s of signs) {
    patch(R,seal,[grille(s,0),grille(s,.025)],s>0);
    patch(R,seal,[0,.026].map(d=>line(2,t=>point(s,t*2-1,d))),s<0);
    if(!far){
      const edge=(u,d)=>line(4,t=>point(u*s,2*t-1,d));
      patch(R,black,[edge(.954,.019),edge(.968,.026),edge(1.017,.026),edge(1.034,.011)],s<0);
      const k=s*.618;
      patch(R,0x424442,[0,.009].map(offset=>[point(k+offset,-1,.006),point(k+offset,1,.006)]));
    }
  }
  const bars=far?2:estate?6:5;
  for(let i=0;i<bars;i++){
    const t=(i+.5)*2/bars-1;
    patch(R,estate?0x3b3c39:0x303637,[grille(t-.048,.021,.968),grille(t+.017,.022,.968)],true);
    if(!far)patch(S,i===bars-1?0xa5aba6:0x5f6764,[grille(t+.017,.022,.968),grille(t+.042,.014,.968)],true);
  }
  if(!far){
    patch(S,0x979d98,[grille(.984,.027),grille(1.024,.025)],true);
    patch(R,seal,[grille(-1.021,.024),grille(-.988,.026)],true);
  }
  patch(P,white,[grille(1.026,.021),cross(far?3:8,k=>[k*(gw+.02),lipY-.032-.009*k*k,zMin-.022+.005*k*k])],true);
  patch(P,white,[cross(far?3:8,k=>[k*.648,.45,zMin-.024+.016*k*k]),grille(-1.02,.021)],true);

  // A second inlet below the bumper. The upper seal follows the actual
  // bumper sweep in cars.mjs so it returns up both sides.
  if(!far) {
    const low=(k,y,d)=>[k*.603,y,-a-.079+.022*k*k-d];
    for(const s of signs){
      const row=(y,d)=>line(4,t=>low(s*(.339+.618*t),y,d));
      patch(R,black,[row(.274,0),row(.373,0)],s>0);
      for(const y of [.291,.319,.347]){
        patch(R,0x383b39,[row(y,.004),row(y+.009,.004),row(y+.014,0)],s>0);
      }
      patch(R,seal,[row(.27,-.006),row(.278,.003)],s>0);
    }
  }

  for(const s of signs) {
    const left=estate?.407:.39,right=estate?.763:.772;
    // Return to the flank with the same radius as the steel wing. An
    // inverted section locates the outer edge of the lamp in the corner.
    const wrap=(x,y)=>{
      if(x<=width(zMin,y))return 0;
      let lo=zMin,hi=zMin+.185;
      for(let i=0;i<14;i++) {
        const mid=(lo+hi)/2;
        if(width(mid,y)<x)lo=mid;else hi=mid;
      }
      return hi-zMin;
    };
    const spot=(u,v,d=0)=>{
      const x=mix(left,right,u)+(.009-.009*u)*v;
      const y=(estate?.613:.608)+(estate?.011:.033)*u+(.071-(estate?.006:.012)*u)*v;
      const turn=wrap(x,y);
      const off=.036+.002*u-.015*u*u;
      return [s*x,y,zMin-off+turn-d];
    };
    const lens=(u,v,d=0)=>{
      const round=v*v*(2*u-1)**6;
      return spot(u-.019*round*(2*u-1),v-.071*round*v,d);
    };
    const rim=(k,d)=>{
      const edge=(u,v)=>lens(.5+(u-.5)*k,v*k,d);
      const n=far?3:9;
      return [...line(n,t=>edge(t,-1)),edge(1,0),...line(n,t=>edge(1-t,1)),edge(0,0),edge(0,-1)];
    };
    const span=(v,d)=>line(far?3:9,u=>lens(u,v,d));
    patch(R,black,[span(-1,-.017),span(1,-.017)],s>0);
    patch(R,seal,[rim(.975,-.021),rim(1,.002),rim(1.062,0)],s<0);
    patch(P,white,[rim(1.062,-.001),rim(1.106,-.004),rim(1.167,-.026)],s<0);
    // Pressed cheek below the lamp, steel brow above it and the web
    // to the radiator. All meet the same physical gasket.
    const wingEdge=(u,bottom)=>{
      const [x,y,z]=lens(u,bottom?-1.11:1.11,-.004);
      if(bottom)return [x,.475,z-.003];
      const k=Math.min(1,Math.abs(x)/deck(zMin,1)[0]);
      const q=lip(s*k,.82,.031);
      return [x,Math.max(y+.004,q[1]),Math.abs(x)>Math.abs(q[0])+1e-5?z+.014:q[2]];
    };
    patch(P,white,[line(far?3:9,u=>wingEdge(u,true)),span(-1.105,-.003)],s>0);
    patch(P,white,[span(1.105,-.003),line(far?3:9,u=>wingEdge(u,false))],s>0);
    const edge=(u,d)=>line(4,t=>lens(u,t*2-1,d));
    patch(P,white,[line(4,t=>point(s*1.009,2*t-1,.016)),edge(-.054,-.004)],s<0);
    if(far){
      patch(S,0x9eaaa3,[span(-.86,-.011),span(.86,-.011)],s>0);
      patch(R,0xcc6c23,[edge(.856,-.002),edge(.961,-.002)],s<0);
      continue;
    }

    if(estate){
      // A single wide reflector on the estate. Eight shallow flutes catch
      // different pieces of the street under the ribbed cover.
      const bowl=(x,y)=>-.014+.004*x*x+.010*y*y;
      const at=(x,y,r,d=bowl(x,y))=>spot(
        .414+r*(.356*x*(1-.064*y**8)-.017*y),r*.802*y*(1-.14*x**8),d);
      for(let i=0;i<8;i++){
        patch(S,0xe3e9e6,line(6,t=>line(2,(u,j)=>{
          const x=(i+u)/4-1,y=2*t-1;
          return at(x,y,1,bowl(x,y)-(j%2)*.0018*(1-y*y));
        })),s>0);
      }
      // Roll the edge from the same stations into the rubber seat.
      const half=[...line(16,t=>[2*t-1,-1]),...[-2,-1,0,1,2].map(i=>[1,i/3])];
      const outline=[...half,...half.map(([x,y])=>[-x,-y]),half[0]];
      const rim=(r,d)=>outline.map(([x,y])=>at(x,y,r,d));
      patch(S,0xbac1ba,[rim(1),rim(1.041,.0025),rim(1.073,-.009)],s<0);
      const bulb=d=>spot(.414,0,d);
      g.rod(S,0xd8c9a9,bulb(-.015),bulb(-.001),.011,10,.008);
      g.rod(S,0x727572,bulb(-.001),bulb(.002),.008,10,.005);
    }else for(const j of [0,1]) {
      // Two spun dishes behind each ribbed cover on the hatch.
      const centre=j===0?.228:.596;
      const rad=j===0?.055:.048;
      const at=(u,v,d)=>spot(centre+u/(right-left),v/.067,d);
      const ring=(r,d)=>line(16,(t,i)=>{
        const angle=t*Math.PI*2;
        return at(rad*r*Math.cos(angle),rad*r*Math.sin(angle),d+(i%2)*.0009);
      });
      patch(S,0xe0e8e9,[ring(.13,-.016),ring(.521,-.012),ring(.88,-.004),ring(1,-.002)],s<0);
      patch(S,0xa7acaa,[ring(.989,-.001),ring(1.046,.0025),ring(1.104,-.007)],s<0);
      g.rod(S,0xdfc69c,at(0,0,-.016),at(0,0,.001),.0095,8);
      g.rod(S,0x676662,at(0,0,.001),at(0,0,.002),.0061,8);
    }
    patch(W,0xdde3dd,line(5,t=>line(16,u=>lens(u,2*t-1,.004+.003*Math.sin(Math.PI*u)*Math.sin(t*Math.PI)))),s>0);
    patch(S,0xd3d7d3,[span(.766,.002),span(.907,.001)],s>0);
    patch(R,0x873716,[edge(.812,.001),edge(.98,.001)],s<0);
    for(let i=0;i<5;i++){
      const k=.826+i*.03;
      patch(R,0xe58534,[edge(k,.0025),edge(k+.011,.003)],s<0);
    }
    for(const t of [-.774,-.693,.587])patch(S,0x767e7b,[span(t,.006),span(t+.025,.006)],s>0);
    for(let i=0;i<12;i++){
      const u=.031+i*.065;
      patch(S,0x636967,[edge(u,.006),edge(u+.0027,.0065)],s<0);
    }
  }
}

// The early saloon has a single stamped surround under the tip of the
// bonnet. The pair of sealed beams sits behind a common fluted lens.
// Unlike the later cars the upright grille has a bright rolled edge.
export function saloonFace(g,{P,R,S,W,white,deck,zMin,far,roll}) {
  const patch=skin.bind(null,g);
  const cross=(n,f)=>line(n,t=>f(t*2-1));
  const lip=(k,d,h)=>{
    const [x,y,z]=deck(zMin,k);
    const taper=1-.837*Math.max(0,(Math.abs(k)-.845)/.155)**1.4;
    return [x,y-h,z-d*(1-.393*k*k)*taper];
  };
  const folded=far?[[0,0],[.03,.008],[.03,.029]]:
    [[0,0],[.019,.002],[.028,.006],[.031,.01],[.031,.024],[.028,.029]];
  patch(P,white,folded.map(([d,h])=>cross(far?6:20,k=>lip(k,d,h))));
  patch(R,0x17191a,[.028,.036].map(h=>cross(far?6:20,k=>lip(k,.027,h))));
  if(!far)for(const s of signs) {
    const path=folded.map(([d,h])=>lip(s*.845,d,h));
    roll(R,0x17191a,path,.003,5);
  }
  // The second pressing sits below the lid and above the bumper. It
  // carries both reflectors on a continuous rubber strip.
  const bridge=(k,y,d)=>[k*.786,y,zMin-d+.013*k*k+.008*k**8];
  const bar=(y,d)=>cross(far?6:22,k=>bridge(k,y,d));
  patch(P,white,[bar(.445,.013),bar(.46,.031),bar(.492,.033),bar(.516,.027)],true);
  patch(R,0x18191a,[bar(.434,.018),bar(.447,.021)],true);
  patch(R,0x1b1c1b,[bar(.507,.024),bar(.728,.026)],true);
  patch(P,white,[bar(.724,.023),bar(.734,.027),cross(far?6:22,k=>lip(k,.8*.029,.035))],true);
  if(!far) {
    // A seam just above the bumper runs into the lower side moulding.
    patch(R,0x282826,[bar(.472,.034),bar(.478,.033)],true);
    for(const s of signs){
      const cooling=(y,d)=>line(8,t=>bridge(s*(.236+.436*t),y,d));
      patch(R,0x1a1a1a,[cooling(.185,.012),cooling(.226,.013)],s>0);
      patch(R,0x525251,[cooling(.209,.014),cooling(.215,.015),cooling(.218,.009)],s>0);
    }
  }

  const centre=(k,t,d)=>[k*(.36+.01*t),.622+t*.111,zMin-d+.006*k*k+.002*t+.017*Math.max(0,-t)**3];
  const row=(t,d)=>cross(far?3:9,k=>centre(k,t,d));
  const outline=(scale,d)=>{
    const a=(k,t)=>centre(k*scale,t*scale,d);
    return [...line(far?3:9,k=>a(k*2-1,-1)),...line(2,t=>a(1,t*2-1)).slice(1),
      ...line(far?3:9,k=>a(1-k*2,1)).slice(1),...line(2,t=>a(-1,1-t*2)).slice(1)];
  };
  patch(R,0x121415,[row(-1,.028),row(1,.028)],true);
  patch(R,0x2c2e2d,[outline(.95,.028),outline(.978,.048),outline(1.044,.023)]);
  const levels=far?[[.969,.047],[1.028,.049]]:[[.966,.045],[.978,.053],[1.014,.055],[1.028,.051],[1.043,.03]];
  patch(S,0xc6c7be,levels.map(([s,d])=>outline(s,d)));
  if(!far){
    for(const k of [-.66,-.334,0,.334,.66]){
      patch(R,0x565954,[-.016,.016].map(dk=>[centre(k+dk,-.98,.033),centre(k+dk,.98,.033)]));
    }
  }
  const n=far?3:8;
  for(let i=0;i<n;i++) {
    const t=(i+.5)*1.904/n-.952;
    patch(R,0x363936,[row(t-.049,.042),row(t+.017,.044)],true);
    if(!far)patch(S,0xa9ada9,[row(t+.017,.044),row(t+.043,.042),row(t+.051,.032)],true);
  }

  for(const s of signs){
    const spot=(u,v,d)=>{
      const turn=.011*u+.024*u**6;
      return [s*(.379+.407*u+.004*v),.623+.092*v-.006*u,zMin-d+turn+.004*v];
    };
    const edge=(u,d)=>line(far?1:5,t=>spot(u,2*t-1,d));
    const strip=(v,d)=>line(far?3:10,u=>spot(u,v,d));
    const frame=(q,d)=>{
      const at=(u,v)=>spot(.5+q*(u-.5),v*q,d);
      return [...line(far?3:10,t=>at(t,-1)),at(1,0),...line(far?3:10,t=>at(1-t,1)),at(0,0),at(0,-1)];
    };
    patch(R,0x232426,[strip(-1,.034),strip(1,.034)],s>0);
    patch(R,0x1e211f,[frame(.947,.032),frame(.962,.067),frame(1,.065),frame(1.018,.039)],s<0);
    patch(P,white,[frame(1.018,.039),frame(1.056,.034),frame(1.151,.011)],s<0);
    if(far) {
      patch(S,0xb4bbb8,[strip(-.81,.061),strip(.81,.061)],s>0);
      patch(R,0xce7221,[edge(.832,.063),edge(.958,.063)],s<0);
      continue;
    }
    patch(S,0xbac0bc,[frame(.872,.056),frame(.888,.067),frame(.903,.068),frame(.946,.061)],s<0);
    // Only a narrow dark gap separates the two pressure rings.
    for(const u of [.223,.601]){
      const ring=(r,d)=>line(22,(t,i)=>{
        const a=t*2*Math.PI;
        return spot(u+r*Math.cos(a)/.407,r*Math.sin(a)/.092,d+(i%2)*.0011);
      });
      patch(S,0xe4e5dd,[ring(.011,.037),ring(.021,.041),ring(.042,.049),ring(.063,.058)],s<0);
      patch(S,0xc1c4c1,[ring(.063,.058),ring(.066,.062),ring(.071,.062),ring(.073,.037)],s<0);
      g.rod(S,0xdbc99c,spot(u,0,.036),spot(u,0,.057),.012,9,.008);
      g.rod(S,0x575b59,spot(u,0,.057),spot(u,0,.059),.0072,9);
    }
    patch(W,0xd6d9d7,line(5,t=>line(14,u=>{
      const v=2*t-1;
      return spot(.024+.952*u,v*.938,.066+.0031*(1-v*v)-.004*(2*u-1)**4);
    })),s>0);
    for(let j=0;j<22;j++){
      const u=.047+j*.035;
      patch(S,j%3?0x747b7a:0x9fa6a3,[edge(u,.064),edge(u+.0027,.065)],s<0);
    }
    const amber=(u,d)=>[spot(u,-.866,d),spot(u,.866,d)];
    patch(R,0x97471a,[amber(.801,.062),amber(.951,.062)],s<0);
    for(let j=0;j<6;j++){
      const u=.814+.022*j;
      patch(R,0xff9133,[amber(u,.062),amber(u+.013,.066)],s<0);
    }
    for(const v of [-.746,-.685,.682,.74]){
      patch(S,0xbfc2bf,[strip(v,.064),strip(v+.027,.064)],s>0);
    }
  }
}
