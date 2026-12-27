// Three original bodies with separate wing, valance, cabin, door and arch pressings.
// Regenerate as a set with node art/machines/park.mjs
import { Builder, signs, v, X, Y, Z, orient } from './geometry.mjs';
import { skin, line, mix, enamel } from './coach.mjs';
import { wheels } from './wheels.mjs';
import { face, saloonFace } from './front.mjs';
import { hatchLight } from './hatch.mjs';
import { trim } from './trim.mjs';
import { driving } from './driving.mjs';
import { stamp } from './stamp.mjs';
import { traces, permit, baggage } from './glazing.mjs';

const white=0xfffefa, black=0x1b1d1c, rubber=0x282b2b, window=0x112127, silver=0xbbbcb8;
const paint='carPaint', steel='aluminium', dark='rubber', glass='glass', glow='emitter';
const shapes={};
const bodies=[
  // Eighties three-box. High waist crease, chrome rain gutter and narrow pillars.
  {name:'saloon',half:2.397,w:.903,h:1.447, axle:.728,rad:.31,hubs:[-1.421,1.374],
    pillars:[-1.041,.078,1.561],cap:[-.424,.163,1.068],lip:.047, crown:.033,track:.103},
  // Short-overhang hatch. Quicker windscreen rake, rising belt, black rear daylight opening.
  {name:'compact',half:1.979,w:.885,h:1.531, axle:.711,rad:.31,hubs:[-1.267,1.289],
    pillars:[-1.137,.053,1.657],cap:[-.29,.142,1.211],lip:.077,crown:.074,track:.106},
  // Short nineties estate. Square tail, separate rear quarter-light,
  // two raised luggage rails, a ribbed bumper and divided vertical lamps.
  {name:'estate',half:1.979,w:.885,h:1.628,axle:.711,rad:.31,hubs:[-1.267,1.289],
    pillars:[-1.137,-.099,1.758],cap:[-.529,.04,1.526],lip:.077,crown:.041,track:.106}
];
const sq=x=>x*x;
const clamp=x=>Math.min(1,Math.max(0,x));
function build(g,model,far,blocker=false) {
  const {name,w,h,half,axle,rad,hubs,pillars,cap,lip,crown,track}=model;
  const estate=name==='estate', old=name==='saloon', pre=(far?'coarse':name)+'_';
  const P=pre+paint, S=pre+steel, R=pre+dark, W=pre+glass, L=pre+glow;
  const patch=skin.bind(null,g);
  const box=(name,col,centre,size,radius=0,rot=null)=>g.box(name,col,centre,size,rot,far?0:radius);
  function roll(key,col,path,thick,seg=6) {
    for(let i=1;i<path.length;i++)g.rod(key,col,path[i-1],path[i],thick,far?4:seg,thick,true);
  }
  const n=old?.022:.066,feet=old?.182:.189,top=old?.923:.991,open=rad+(blocker?.044:.035),hub=rad-.006;
  const zMin=-half+lip, zMax=half-lip;
  const waist=z=>top+z*(old?.018:.065)-(old?.112:blocker?.18:estate?.137:.143)*sq(clamp((pillars[0]-z)/(pillars[0]-zMin)))
    -(old?.077:.057)*sq(clamp((z-pillars[2])/(zMax-pillars[2])));
  const sweep=old?.019:.051;
  // Quarter panels go tangent to both the sill and the end panel. Leave the
  // windscreen flange deeper and narrower on the five-door.
  const turn=old?.089:.138, straight=half-lip-turn;
  const flare=z=>{
    const t=clamp((Math.abs(z)-straight)/turn);
    return n*sq(z/half)+turn*(1-Math.sqrt(1-t*t));
  };
  const lower=z=>Math.max(feet,...hubs.map(q=>Math.abs(q-z)<open?hub+Math.sqrt(sq(open)-sq(q-z)):feet));
  const inset=u=>.051*sq(clamp(1-u/.282))+.058*sq(clamp((u-.702)/.298));
  const width=(z,y)=>{
    const u=(y-feet)/(waist(z)-feet);
    const shoulder=old?.145:.164, crease=waist(z)-y-shoulder;
    const sideCrown=sweep*(sq(u-.465)-.037);
    const pressed=(old?.0039:.0065)*Math.exp(-sq(crease/.022))-.004*Math.exp(-sq((crease+.022)/.019));
    const swell=(old?.006:.012)*Math.exp(-sq((y-waist(z)+.145)/.084));
    return w-flare(z)-inset(u)-sideCrown+swell+pressed;
  };
  const side=(s,z,u,d=0)=>{
    const y=mix(feet,waist(z),u);
    return [s*(width(z,y)+d),y,z];
  };
  const crownAt=z=>.028+.013*(1-Math.abs(z/half));
  const deck=(z,k)=> {
    const [x,y]=side(1,z,1);
    return [k*x,y+(1-k*k)*crownAt(z),z];
  };
  // Depth behind all four wheel arches. Openings are cut in each wing before its seam is rolled in.
  box(R,0x121313,[0,.346,.017],[1.451,.332,half*2-.274],.029);
  box(R,0x1e2123,[0,.689,.017],[1.411,.263,2.71],.017);
  const hood=[],boot=[];
  const seams=[zMin,pillars[0]+.031,pillars[1]+.019,pillars[2]-.156,zMax];
  for(const s of signs){
    for(let k=0;k<4;k++){
      const z0=seams[k]+(k===0?0:.002),z1=seams[k+1]-(k===3?0:.002);
      const values=line(far?2:12,t=>mix(z0,z1,t));
      if(k===0||k===3)for(const z of line(far?2:9,t=>(k===0?-1:1)*(straight+turn*Math.sin(Math.PI*t/2))))
        if(z>z0&&z<z1)values.push(z);
      if(!far) values.push(z0+.004,z1-.004);
      for(const a of hubs){
        for(const z of line(far?8:24,t=>a+open*Math.cos(t*Math.PI)))if(z>z0&&z<z1)values.push(z);
        for(const d of signs){
          const z=a+d*(open+.003);
          if(z>z0&&z<z1)values.push(z);
        }
      }
      values.sort((a,b)=>a-b);
      // Share every wing station with the bonnet. A uniform interpolation
      // across the rapidly turning corner left a slit of daylight.
      if(k===0&&s<0&&!blocker)for(const zz of values)if(zz<=pillars[0])hood.push(zz);
      if(k===3&&s<0&&!blocker)for(const zz of values)if(zz>=pillars[2])boot.push(zz);
      const u=blocker?[0,.78,1]:far?[0,.147,.719,.881,.963,1]:[0,.012,.031,.082,.166,.24,.37,.52,.636,.703,.736,.752,.77,.785,.8,.818,.831,.844,.86,.88,.923,.967,.991,1];
      patch(P,white,u.map(t=>values.map(z=>{
        const v=Math.max(t,(lower(z)-feet)/(waist(z)-feet));
        const cut=far?0:Math.min(z-z0,z1-z)<.002?-.005:0;
        const d=cut;
        return side(s,z,v,d);
      })),s>0,(pt,no,col)=> {
        // The arched cutouts have very unequal edge lengths. Sample the slope
        // of the uncut pressing on both sides of the vertex. An area-weighted
        // mesh normal would print each arch segment into the reflection.
        const {y,z}=pt;
        const shoulder=Math.min(z-z0,z1-z);
        const dz=(width(z+.00075,y)-width(z-.00075,y))/.0015 + ((!far||blocker)&&shoulder<.002?(z-z0<.002?1.25:-1.25):0);
        const dy=(width(z,y+.00075)-width(z,y-.00075))/.0015;
        no.set(s,-dy,-dz).normalize();
        const dirt=.59*Math.exp(-Math.max(0,y-feet)*4.81)+.136*Math.exp(-sq((z-hubs[0]-.45)/.48))+
          .26*Math.exp(-sq((Math.hypot(y-hub,z-(z<0?hubs[0]:hubs[1]))-open)/.061));
        col.multiplyScalar(Math.max(.21,1-dirt));col.b*=1-.31*dirt;
      });
      if(!far&&k>0){
        const low=(lower(z0)-feet)/(waist(z0)-feet);
        roll(R,black,line(9,t=>side(s,z0-.002,mix(low,1,t),-.013)),.011);
      }
    }
    for(const z of hubs) {
      const arch=(r,amount)=>{
        const arc=line(far?8:24,t=>{
          const a=Math.PI*t,ty=hub+r*Math.sin(a),tz=z-r*Math.cos(a);
          const u=(ty-feet)/(waist(tz)-feet);
          const p=side(s,tz,u,amount);
          p[1]=Math.min(p[1],waist(tz)-.008);
          return p;
        });
        if(far)return arc;
        // Roll both ends into the sill below the axle line.
        const end=d=>side(s,z+d*r,.018,amount*.48);
        return [end(-1),...arc,end(1)];
      };
      patch(old?R:P,old?rubber:white,[arch(open-.012,-.152),arch(open-.012,.007),
        ...(far?[]:[arch(open-.009,.012),arch(open+.008,.011)]),arch(open+.021,-.003)],s>0);
      if(far&&!blocker) {
        const felt=r=>line(8,t=>[s*(axle+.049),hub+r*Math.sin(t*Math.PI),z-r*Math.cos(t*Math.PI)]);
        patch(R,0x090a0b,[felt(rad-.016),felt(open+.019)],s>0);
      }
      if(!far) {
        // A continuous, nearly vertical felt baffle. It covers both ends of
        // the floor sill so their upward-facing surfaces cannot catch the sky.
        const lining=(r,depth)=>[
          [s*(axle+depth),feet-.005,z-r],
          ...line(28,t=>[s*(axle+depth),hub+r*Math.sin(t*Math.PI),z-r*Math.cos(t*Math.PI)]),
          [s*(axle+depth),feet-.005,z+r],
        ];
        patch(R,0x0b0b0c,[lining(rad-.018,.067),lining(rad-.008,.091),
          lining(open-.005,.104),lining(open+.026,.095)],s>0);
        box(R,0x111315,[s*(axle-.109),.416,z],[.051,.468,open*2-.004]);
        for(const d of signs)box(R,black,[s*(axle-.052),.228,z+d*(open-.021)],[.142,.121,.045]);
      }
    }
    box(R,black,[s*(w-.05),feet+.009,.001],[.084,.054,hubs[1]-hubs[0]-2*open-.022],.012);
    if(old){
      box(R,rubber,[s*(w+.007),.524,-.011],[.018,.064,1.973],.008);
      if(!far)box(S,silver,[s*(w+.015),.541,-.011],[.011,.014,1.968],.004);
    }
  }
  // Sprung blinds sit behind the outer panes, in the existing trim batch.
  // The top edge is a narrow stiffener with a rolled black hem.
  function blind(edge){
    const levels=far?[0,.52,.94]:[0,.035,.40,.87,.908,.916,.942];
    const shade=levels.map(t=>line(1,k=>edge(t,k)));
    for(const flip of [false,true])patch(R,0x373a3b,shade,flip,(_p,_n,c,[,v])=>{
      const t=levels[Math.round((1-v)*(levels.length-1))];
      c.multiplyScalar(t<.035||t>.91?.32:t>.90?1.52:1);
    });
  }
  // Four adjoining ruled surfaces. Shared edge equations avoid daylight at the A and C pillars.
  const roof=(z,k)=> {
    const u=(z-cap[0])/(cap[2]-cap[0]);
    return [k*(w-track-.026-.024*sq(u-.51)),h-crown*k*k-.033*sq(2*u-1),z];
  };
  const glassEdge=(s,u,t)=>{
    const low=deck(mix(pillars[0],pillars[2],u),s),high=roof(mix(cap[0],cap[2],u),s);
    return [mix(low[0],high[0],t)+s*(old?.011:.032)*Math.sin(Math.PI*t),
      mix(low[1],high[1],t),mix(low[2],high[2],t)];
  };
  const screen=(d,k,t)=>{
    const i=d<0?0:2, low=deck(pillars[i],k),high=roof(cap[i],k);
    const x=mix(low[0],high[0],t)+k*(old?.011:.032)*Math.sin(Math.PI*t);
    // The glass wraps into the A-pillars. Keep the ends and centreline
    // but bend more sharply by the seals, so they catch the opposite shop.
    const bend=old?.068:estate?(d<0?.092:.079):(d<0?.108:.081);
    // The estate has a steeper, flatter rear screen. The hatch has nearly
    // cylindrical bends around both pillars. Keep the flange stationary.
    const arc=old?1-k*k:estate?1-.68*k*k-.32*k**4:Math.cos(k*Math.PI*.5);
    const roll=Math.sin(Math.PI*t);
    const rise=roll*(1+(estate?.26:old?.07:.45)*(1-roll));
    const lean=(old?-.014:estate?.014:.017)*Math.sin(2*Math.PI*t)*arc;
    return [x,mix(low[1],high[1],t),mix(low[2],high[2],t)+d*(arc*bend*rise+lean)];
  };
  const cross=(n,f)=>line(n,t=>f(t*2-1));
  const columns=blocker?4:far?6:20, rows=blocker?2:far?4:8;
  for(const d of signs){
    const end=d<0?zMin:zMax,i=d<0?0:2;
    if(d<0&&!blocker){
      hood.push(pillars[0]);
      const stations=Array.from(new Set(hood));
      const zones=far?[-1,-.845,-.526,0,.526,.845,1]:[-1,-.93,-.854,-.845,-.836,-.736,-.512,-.227,0,.227,.512,.736,.836,.845,.854,.93,1];
      patch(P,white,stations.map(z=>zones.map(k=>{
        const p=deck(z,k);
        if(!old)p[1]-=.009*(1-k*k)*Math.sin(Math.PI*(z-zMin)/(pillars[0]-zMin));
        if(!far&&Math.abs(k)===.845)p[1]-=.0026;
        return p;
      })),true);
    }else if(d>0&&!blocker&&!far){
      boot.unshift(pillars[2]);
      const zones=[-1,-.935,-.678,-.32,0,.32,.678,.935,1];
      patch(P,white,boot.map(z=>zones.map(k=>deck(z,k))),true);
    }else patch(P,white,line(rows,t=>cross(columns,k=>deck(mix(end,pillars[i],t),k))),d<0);
    patch(W,window,line(far?4:rows,t=>cross(far?10:columns,k=>screen(d,k,t))),d<0);
    for(const t of [0,1])roll(R,black,cross(far?2:13,k=>screen(d,k,t)),.019);
    if(!far){
      if(d<0||!old)traces(g,W,d,(k,t)=>screen(d,k,t));
      if(old&&d<0)permit(g,R,(k,t)=>screen(d,k,t));
      // Ceramic ink border behind the glazing, black vertical rubber, sprung wiper arms.
      for(const t of [0,1])patch(R,0x141718,[0,.046].map(edge=>cross(14,k=>{
        const p=screen(d,k,t?1-edge:edge);p[2]-=d*.006;return p;
      })),d<0!==Boolean(t));
      if(d<0||!old)for(const pos of d<0?[-.393,.431]:[.106]){
        const path=line(7,t=>{
          const pt=screen(d,pos-.339+.685*t,.072+t*.045);
          pt[2]+=d*.014;
          return pt;
        });
        roll(R,0x171718,path,.008,5);
        g.rail(R,rubber,screen(d,pos-.342,.024),path[4],.015,.018);
      }
      for(const s of signs) {
        if(d<0)roll(R,0x1e2021,hood.filter((z,i)=>z<=zMin+.16||z===pillars[0]||i%4===0).map(z=>deck(z,s*.845)),.0027,5);

      }
    }
  }
  patch(P,white,line(rows,t=>cross(columns,k=>roof(mix(cap[0],cap[2],t),k))),true);
  for(const s of signs) {
    const pane=(u,t)=>glassEdge(s,u,t);
    if(estate){
      const rack=u=>{
        const p=roof(mix(cap[0]+.125,cap[2]-.139,u),s*.804);
        p[1]+=.061-.038*Math.abs(2*u-1)**6;
        return p;
      };
      roll(S,0x949c99,line(far?3:11,rack),.021);
      for(const u of [0,.498,1]){
        const [x,y,z]=rack(u);
        box(R,rubber,[x,y-.025,z],[.062,.07,.116],.012);
      }
      roll(R,0x26282a,line(far?2:8,t=>pane(.754-.04*t,t)),.034,7);
      if(!far) {
        box(R,black,[s*.869,.379,.012],[.027,.068,1.834],.004);
        box(S,silver,[s*.881,.394,.012],[.006,.009,1.795]);
      }
    }
    patch(W,window,line(rows,t=>line(far?3:16,u=>pane(u,t))),s>0);
    // Wide rear sail on the hatch alone. Bright reveal and black rubber separated.
    const b=(pillars[1]-pillars[0])/(pillars[2]-pillars[0]);
    const btop=(cap[1]-cap[0])/(cap[2]-cap[0]);
    if(name==='compact'&&!blocker){
      // The back door's pull-up shade rises from the waist seal. Leave
      // the headrests in front of it and the outside pane free to reflect.
      blind((t,k)=>{
        const u=mix(mix(b+.021,btop+.027,t),mix(.928,.822,t),k);
        const [x,y,z]=pane(u,t);
        return [x-s*.031,y,z];
      });
    }
    for(const [l0,l1,r0,r1,material] of [[-.007,-.013,.028,.043,P],[b-.026,btop-.039,b+.025,btop+.033,R],
      [old?.951:.912,old?.913:.801,1.004,1.008,P]]){
      patch(material,material===P?white:black,line(far?2:8,t=>line(far?1:4,k=>{
        const u=mix(mix(l0,l1,t),mix(r0,r1,t),k);
        const p=pane(u,t);p[0]+=s*(.005+.006*(1-sq(2*k-1)));return p;
      })),s>0);
      if(!far)for(const [l,r] of [[l0,l1],[r0,r1]]){
        roll(R,0x222526,line(6,t=>pane(mix(l,r,t),t)),.009);
      }
    }
    for(const t of [0,1]){
      const path=line(far?3:15,u=>pane(u,t));
      roll(R,black,path,.017);
      if(!far && (old||!t)) roll(S,silver,path.map(([x,y,z])=>[x+.014*s,y-.003,z]),.006);
    }
    if(!far){
      roll(P,white,line(7,t=>pane(0,t)),.031,8);
      roll(P,white,line(7,t=>pane(1,t)),.029,8);
      for(const j of [1,2]){
        const z=(j===1?seams[2]:seams[3])-.142,p=side(s,z,.695,.004);
        box(R,black,p,[.019,.043,.162],.009);
        box(old?S:P,old?silver:white,[p[0]+s*.018,p[1]+.008,z],[.029,.022,.179],.009);
        if(old)g.rod(S,silver,[p[0],p[1]-.046,z+.051],[p[0]+.01*s,p[1]-.046,z+.051],.012,9);
      }
      if(s>0){
        const c=side(s,hubs[1]+.382,.735,.003);
        g.ring(R,black,c,.071,.0029,orient(Y,Math.PI/2),22,5);
      }
    }
    const base=pane(.054,.045),m=[s*(w+.084),base[1]+.057,base[2]+.031];
    const rotation=orient(Y,-s*.235);
    if(blocker)box(old?R:P,old?black:white,m,[.158,.117,.088],0,rotation);
    else {
      // Both short bodies bury the mirror stalks in the door and casing.
      // Exchange their hidden end caps for the rear shades.
      g.rod(R,black,base,m,.026,far?5:8,.026,!old);
      if(!far)g.rod(R,rubber,pane(.067,.036),[m[0],m[1]-.043,m[2]-.019],.021,8,.021,!old);
      // Pressed shell, tapered boot, rubber return, small curved silver glass.
      const frame=(depth,size)=>line(far?10:20,t=>{
        const wave=x=>Math.sign(x)*Math.abs(x)**(old?.46:.76);
        const x=wave(Math.cos(2*Math.PI*t)),y=wave(Math.sin(2*Math.PI*t));
        const point=v([.087*size*x,.061*size*y*(1-.115*s*x)+.005*s*x,depth]);
        return point.applyQuaternion(rotation).add(v(m)).toArray();
      });
      if(far){
        patch(old?R:P,old?rubber:white,[frame(-.052,.01),frame(-.029,.881),frame(.031,1)]);
        patch(R,black,[frame(.031,1),frame(.041,.861)]);
        patch(pre+'chrome',0x7996a0,[frame(.041,.861),frame(.042,.006)]);
      }else{
        patch(old?R:P,old?rubber:white,[frame(-.054,.005),frame(-.05,.427),
          frame(-.036,.797),frame(-.014,.953),frame(.014,1),frame(.033,.994)]);
        patch(R,black,[frame(.033,.994),frame(.041,.961),frame(.044,.916),frame(.041,.87),frame(.034,.85)]);
        patch(pre+'chrome',0xd6d9d7,[frame(.034,.855),frame(.039,.5),frame(.041,.006)]);
      }
    }
    if(!far){
      // Shadowed top of the door card between the side pane and the seat.
      // Follow the waist so the pavement cannot show through below it.
      const lip=(u,dx,dy)=>{
        const p=glassEdge(s,u,0);
        return [p[0]-s*dx,p[1]-dy,p[2]];
      };
      patch(R,0x1b1c1e,[[.003,.018],[.072,.021],[.091,.064],[.073,.234]]
        .map(([dx,dy])=>line(12,u=>lip(u,dx,dy))),s>0);
    }
    // Interior with deep parcel shelf, leather seats and head restraints.
    for(const j of [0,1]){
      const z=j?.881:-.072;
      if(!far){
        const q=orient(X,.153);
        box(R,old?0x493d36:0x414546,[s*.392,.844,z],[.46,.515,.144],.054,q);
        box(R,old?0x54483c:0x555857,[s*.392,1.143,z+.048],[.283,.172,.14],.053,q);
        for(const d of signs) {
          box(R,0x303337,[s*.392+d*.186,.829,z-.048],[.097,.423,.134],.038,q);
          g.rail(R,0x79756e,[s*.392+d*.094,1.08,z-.027],[s*.392+d*.094,1.203,z-.009],.005,.005);
        }
        box(R,0x424241,[s*.392,.873,z-.079],[.258,.309,.031],.011,q);
        box(R,0x24272a,[s*.392,.563,z-.166],[.513,.16,.421],.041);
        for(const d of signs) g.rod(S,0x575855,[s*.392+d*.063,1.019,z+.052],[s*.392+d*.063,1.14,z+.053],.008,5);
      }
    }
  }
  // The estate carries a single blind on its luggage cover, between the
  // seat backs and tailgate. Leave a narrow clear strip under the roof.
  if(estate&&!blocker)blind((t,k)=>[(2*k-1)*(.713-.034*t),1.027+.482*t,1.501-.045*t]);
  // Headlining and parcel shelf block the bright shop windows at grazing angles.
  if(!far){
    if(old)baggage(g,R);
    // Follow the steel pressing right out to the four glass seals. A flat
    // pad leaves a line of daylight between the headlining and cant rail.
    const lining=(u,k,t)=>{
      const [x,y,z]=roof(mix(cap[0],cap[2],u),k);
      return [x-.017*t*k,y-t*(.041+.012*k*k),z-.012*t*(2*u-1)];
    };
    patch(R,0x383634,line(rows,u=>cross(10,k=>lining(u,k,1))));
    for(const s of signs){
      patch(R,black,[0,1].map(t=>line(rows,u=>lining(u,s,t))),s<0);
      patch(R,black,[0,1].map(t=>cross(10,k=>lining(s>0?1:0,k,t))),s>0);
    }
  }else{
    box(R,0x1b1c1d,[0,h-crown-.055,(cap[0]+cap[2])/2],[1.286,.054,cap[2]-cap[0]-.043],.014);
    box(R,black,[0,.92,.729],[1.303,.361,.138]);
    for(const d of signs) {
      box(R,0x403c38,[d*.392,.864,-.08],[.454,.49,.124]);
      box(R,0x494946,[d*.392,1.13,-.037],[.272,.157,.133],.043);
    }
  }
  box(R,0x16191a,[0,.796,pillars[0]+.163],[1.566,.19,.46],.039);
  box(R,0x242727,[0,.972,1.208],[1.518,.113,.701],.035,orient(X,old?-.012:-.098));
  if(!far){
    g.ring(R,rubber,[-.408,.916,-.532],.172,.017,orient(X,-.502),22,6);
    g.rail(R,rubber,[-.408,.916,-.532],[-.408,.818,-.82],.089,.12);
    const back=screen(-1,0,.835);
    g.rail(R,0x202120,screen(-1,0,.93),[0,back[1]-.025,back[2]+.093],.026,.019);
    box(R,0x1c1c1d,[0,back[1]-.034,back[2]+.082],[.231,.079,.048],.014);
    for(const d of signs) {
      const edge=screen(-1,d*.525,.893);
      box(R,0x292d30,[edge[0],edge[1],edge[2]+.096],[.405,.078,.069],.013,orient(X,-.611));
    }
    for(const d of signs)g.rail(R,0x333536,[-.408,.916,-.532],[-.408+d*.157,.945,-.542],.023,.019);
    box(R,0x202223,[-.408,.916,-.522],[.139,.089,.051],.018);
  }
  // Wrap the valances to the quarter panels. A separate carrier holds the reflectors.
  for(const d of signs){
    const z=d*(half-lip),rear=d>0;
    const plateY=rear?(old?.634:.652):.391;
    const end=(u,k)=>{
      const [x,y]=side(1,z,u);
      const yy=y+(1-k*k)*crownAt(z)*u;
      // Press the plate recess into the tail panel. Return to the rear
      // quarter flange before the separate lens starts.
      const lipY=clamp((.164-Math.abs(yy-plateY))/.047);
      const lipX=clamp((.284-Math.abs(k*x))/.05);
      const bow=(1-k*k)*Math.sin(Math.PI*u)*(old?.014:!rear&&!blocker?.0007:.041);
      const lock=rear&&!estate&&!old&&!far?.011*clamp((.076-Math.hypot(k*x,(u-.748)*.9))/.042):0;
      return [k*x,yy,z+d*(bow-(rear?.039*lipX*lipY:0)-lock)];
    };
    patch(P,white,line(far?3:!old&&!rear?6:23,t=>cross(far?6:!old&&!rear?14:36,k=>end(t,k))),d<0,(p,no,c)=>{
      c.multiplyScalar(.53+.47*clamp((p.y-feet)/.347));
    });
    const pz=rear?z+(old?-.012:.011):d*(half-.002);
    const bumper=(wide,height,setback)=>{
      const r=old?.108:.159, offset=old?.024:.046, center=half-r-setback-offset;
      const k=far?2:7, corners=line(k,t=>[wide-r+r*Math.sin(Math.PI*t/2),center+r*Math.cos(Math.PI*t/2)+offset*.35*(1-t)]);
      const halfpath=side=>[[wide,center-.102],...corners.slice().reverse()].map(([x,z])=>[x*side,height,z*d]);
      return [...halfpath(-1),...line(far?2:11,t=>{
        const u=2*t-1;
        return [u*(wide-r),height,d*(half-setback-offset*.65*u*u)];
      }).slice(1,-1),...halfpath(1).reverse()];
    };
    const wide=w-(old?(blocker?.022:.008):.031);
    const profile=far?[[.215,.094],[.324,.001],[.475,.042]]:
      old?[[.226,.129],[.256,.032],[.271,.004],[.283,.001],[.329,0],[.387,0],[.422,.008],[.435,.02],[.441,.079],[.435,.174]]:
      [[.192,.147],[.229,.088],[.277,.026],[.326,.005],[.379,0],[.418,.005],[.451,.017],[.467,.033],[.48,.066],[.466,.146]];
    const sweepEnd=(key,color,levels,width=wide)=>patch(key,color,levels.map(([height,setback])=>bumper(width,height,setback)),d<0,
      (p,n,c)=>c.multiplyScalar(.51+.49*clamp((p.y-.213)/.142)));
    sweepEnd(old||estate?R:P,old||estate?rubber:white,profile);
    if(old)sweepEnd(S,0xacafab,[[.335,.002],[.341,-.003],[.377,-.003],[.38,.004]],wide+.003);
    if(!far){
      if(!rear&&!old)sweepEnd(R,0x181919,[[.462,.026],[.47,.031],[.477,.041],[.48,.065]],wide+.001);
      sweepEnd(R,black,[[.17,.186],[.191,.147],[.213,.101],[.222,.096]],wide-.032);
      if(rear){
        // Tailgate reveal folds over the crown of the quarter panel.
        const outer=old?.912:.935;
        for(const s of signs){
          const p=line(12,t=>end(mix(.352,1,t),s*mix(.66,outer,Math.sin(t*Math.PI/2))));
          roll(R,black,p,.0035,5);
          roll(R,black,boot.map(z=>deck(z,s*outer)),.0034,5);
        }
        roll(R,black,line(13,t=>end(.352,(2*t-1)*.66)),.004,5);
        box(R,rubber,[0,plateY+.118,z+.001],[.281,.029,.036],.008);
        box(S,0x939990,[0,plateY+.125,z+.019],[.234,.008,.009],.003);
        if(!old&&!estate){
          // A pressed lip along the gap, picked up in the shop lights
          // even on dark paint. Trace the same surface as the rubber seal.
          const bright=pre+'chrome';
          const reveal=(s,t,dx,dz)=>{
            const p=end(mix(.352,1,t),s*mix(.66,outer,Math.sin(t*Math.PI/2)));
            p[0]+=s*dx; p[2]+=dz;
            return p;
          };
          for(const s of signs){
            const edge=(dx,dz)=>line(19,t=>reveal(s,t,dx,dz));
            patch(P,white,[edge(-.022,.0008),edge(-.011,.004),edge(-.006,.004),edge(-.004,-.002)],s>0);
            patch(bright,0x616461,[edge(.005,.0038),edge(.008,.002)],s>0);
            const folded=t=>boot.slice().reverse().map(z=>deck(z,s*(outer-t)));
            patch(P,white,[folded(.023),folded(.012).map(([x,y,z])=>[x,y+.004,z]),folded(.006)],s>0);
          }
          const lower=(dy,dz)=>line(24,t=>{
            const p=end(.352,(2*t-1)*.66);
            p[1]+=dy; p[2]+=dz;
            return p;
          });
          patch(R,0x16191b,[lower(-.004,.0025),lower(.006,.0045)]);
          patch(bright,0x86918e,[lower(.006,.0041),lower(.012,.0012)]);
          // Latch with a shadowed finger recess and a stainless return.
          box(R,0x121414,[0,.771,z+.016],[.286,.049,.035],.012);
          box(P,white,[0,.793,z+.029],[.31,.025,.018],.009);
          patch(bright,0xa9a89e,[[.788,.039],[.795,.039],[.8,.036]].map(([y,dz])=>
            line(8,t=>[(t-.5)*.264,y,z+dz-.009*sq(2*t-1)])));
          box(R,0x21242a,[0,.757,z+.035],[.119,.025,.012],.005);
          // Two turned lips and their dark return across the actual
          // crown of the boot, between the lid and the painted quarters.
          const seam=(offset,Y)=>line(28,t=>{
            const k=t*2-1;
            const p=deck(z-.014-offset,k*outer);
            p[1]+=Y;
            return p;
          });
          patch(R,black,[seam(-.006,.001),seam(.004,.001)]);
          patch(P,white,[seam(.004,.001),seam(.008,.0041),seam(.021,.0015)]);
          // A barrel lock, fasteners and clear lamp lenses under a brow.
          const base=end(.748,0);
          g.rod(R,0x171819,[0,base[1],base[2]-.004],[0,base[1],base[2]+.006],.026,18);
          g.rod(bright,0x9a9c92,[0,base[1],base[2]+.006],[0,base[1],base[2]+.008],.021,20);
          box(R,0x121516,[0,base[1],base[2]+.009],[.021,.005,.002]);
          for(const sign of signs){
            box(R,0x24292b,[sign*.096,.756,z+.032],[.066,.024,.021]);
            box(S,0xc0b398,[sign*.096,.75,z+.044],[.046,.012,.005]);
          }
          // Individual cut-steel strokes pressed onto the curved sheet.
          // A fictional trim code with no manufacturer emblem.
          const glyphs=[[[0,0,0,1],[0,1,.77,0],[.77,0,.77,1]],[[0,1,.42,0],[.42,0,.82,1]],[[0,0,.39,1],[.39,1,.83,0]],[[0,0,0,1],[0,1,.81,1],[0,.52,.62,.52]]];
          for(let i=0;i<glyphs.length;i++){
            const mark=(a,v,h)=>{
              const p=end(.793+v*.043,.245+i*.062+a*.046);
              p[2]+=h;
              return p;
            };
            for(const [a,v,u,q] of glyphs[i]){
              g.rail(R,black,mark(a,v,.001),mark(u,q,.001),.009,.003);
              g.rail(bright,0xd3d1bd,mark(a,v,.0036),mark(u,q,.0036),.006,.002);
            }
          }
          // Rounded wet scuff edge, flexible lower moulding and two
          // separate corner reflectors recessed into the bumper.
          sweepEnd(R,0x262a2b,[[.257,.039],[.292,.008],[.321,.002],[.332,-.0015]],wide+.002);
          sweepEnd(bright,0x82918e,[[.417,.004],[.424,.004],[.43,.0065],[.433,.008]],wide+.002);
          for(const s of signs){
            const at=(dx,dy,dz)=>[s*(.585+dx),.379+dy,half-.019+dz-dx*.107];
            const yaw=orient(Y,s*.106);
            box(R,0x191917,at(0,0,0),[.204,.056,.022],.009,yaw);
            box(R,0xbb3022,at(0,.001,.012),[.189,.039,.011],.005,yaw);
            for(let j=-5;j<=5;j++)box(bright,0xb54935,at(j*.015,.001,.018),[.003,.027,.0018],0,yaw);
          }
        }
        // A narrow visor and stop lens under the hatch roof.
        if(!old){
          patch(P,white,line(5,t=>cross(16,k=>{
            const [x,y,z]=roof(cap[2],k);
            return [x*(1-.036*t),y+.005*t+.009*Math.sin(t*Math.PI),z+.096*t];
          })));
          box(R,0x711712,[0,h-.056,cap[2]+.064],[.492,.026,.066],.008);
        }
      }
    }
    const formedNose=!rear&&!blocker;
    if(formedNose)(old?saloonFace:face)(g,{P,R,S,W,white,deck,zMin,width,estate,far,roll});
    else if(!rear){
      const gy=old?.645:.498;
      box(R,black,[0,gy,z-.015],[old?.732:1.023,old?.227:.211,.05],.021);
      // The plain blocker omits individual slats.
    }
    box(R,0x121314,[0,plateY,pz],[.344,.169,.028],.007);
    box(blocker?S:R,blocker?0xcec7ad:0xd0ccb9,[0,plateY,pz+d*.016],[.328,.151,.012],.005);
    if(!blocker)stamp(g,R,0,plateY,pz+d*.0234,d);
    if(!far)for(const sign of signs){
      g.rod(R,black,[.113*sign,plateY+.047,pz],[.113*sign,plateY+.047,pz+d*.024],.005,6);
    }
    if(formedNose)continue;
    for(const s of signs){
      const x=s*(old?.578:.573), y=rear?(old?.741:.895):(old?.632:.62);
      const yaw=s*d*(old?.06:.185),rot=orient(Y,yaw);
      const mount=(key,color,xx,yy,depth,dx,dy,dz,round=0)=>{
        const pt=v([s*xx,yy,d*depth]).applyQuaternion(rot).add(v([x,y,z]));
        box(key,color,pt.toArray(),[dx,dy,dz],round,rot);
      };
      if(!rear&&!old){
        // A rolled return from both wing ends into the lens aperture. The
        // reflector bolts behind the edge of this pressing, inside the nose.
        const vec=v,point=(u,v,t)=>{
          const xx=s*(.186+.04*t)*u;
          const yy=(.067+.035*t)*v-.006*u;
          const nose=.059-.097*t;
          const corner=Math.max(0,u)*t;
          const o=tx=>Math.max(0,Math.min(1,tx));
          const p=vec([xx,yy,-nose+.019*t*u]).applyQuaternion(rot).add(vec([x,y,z]));
          p.x+=s*corner*.038;
          p.z+=corner*.043;
          p.y-=.009*Math.abs(u)*v*o(t);
          return p.toArray();
        };
        const rim=(t)=>[
          ...line(5,u=>point(2*u-1,-1,t)),
          ...line(3,u=>point(1,2*u-1,t)).slice(1),
          ...line(5,u=>point(1-2*u,1,t)).slice(1),
          ...line(3,u=>point(-1,1-2*u,t)).slice(1),
        ];
        patch(P,white,[rim(0),rim(.085),rim(.21),rim(1)],s<0);
      }
      if(rear&&!old){
        if(estate&&!far){
          // Press the gasket and the ribbed lens to the actual tail surface.
          // A flat carrier at the corner would stand clear of the wing.
          const lens=(u,t,depth)=>{
            const k=mix(.731,.997,u);
            const p=end(mix(.451,.945,t),s*k);
            p[2]+=depth;
            return p;
          };
          const insert=(key,col,margin,lo,hi,depth,n)=>{
            const span=(t,v)=>line(8,a=>{
              const round=.043*Math.max(0,1-Math.min(t-lo,hi-t)/.026)**2;
              const u=mix(margin+round,1-margin-round,a);
              return lens(u,t,v+.0023*(1-sq(2*a-1)));
            });
            const ts=[lo,lo+.008,...line(n,t=>mix(lo+.017,hi-.017,t)),hi-.008,hi];
            const front=ts.map(t=>span(t,depth));
            const flange=ts.map(t=>span(t,depth-.007));
            patch(key,col,front,s<0);
            for(const i of signs){
              const j=i===1?-1:0;
              patch(key,col,[front.at(j),flange.at(j)],s*i<0);
              patch(key,col,[front.map(r=>r.at(j)),flange.map(r=>r.at(j))],s*i>0);
            }
          };
          insert(R,black,0,0,1,.0038,12);
          insert(R,0x741b17,.042,.018,.982,.007,10);
          insert(L,0xda331e,.09,.618,.934,.0096,3);
          insert(S,0xbfc2af,.09,.448,.59,.0096,2);
          insert(R,0xa15c26,.09,.273,.42,.0096,2);
          // Each rib has a little sloping face. It can return a window
          // or the sky even though the centre of the stop lens stays dark.
          for(let j=0;j<12;j++){
            const row=.105+.071*j;
            const groove=(dt,dz)=>line(6,a=>lens(.094+.812*a,row+dt,dz-.002*sq(2*a-1)));
            patch(R,0x531511,[groove(0,.0118),groove(.004,.0145)],s<0);
            patch(pre+'chrome',j===5||j===6?0xafa89a:0xb86d5a,[groove(.004,.0145),groove(.012,.0118)],s<0);
          }
        }else if(estate){
          mount(R,black,.089,-.094,.016,.178,.427,.061,.014);
          mount(R,0x741b17,.089,-.094,.048,.159,.405,.014,.005);
          mount(L,0xdb381c,.089,.029,.056,.132,.112,.008,.004);
          mount(S,0xbfc2af,.089,-.082,.057,.129,.061,.009,.003);
          mount(R,0xa15c26,.089,-.154,.057,.13,.057,.007);

        }else if(!blocker){
          hatchLight(g,{R,S,L,end,side,zMax,turn,s,far});
          mount(R,0xa52218,.071,-.387,.022,.19,.024,.008,.003);
        }else{
          // Keep the original envelope of the bake proxy.
          const rim=(sign,t)=>line(far?3:8,k=>{
            const u=2*k-1, xx=s*(.176*u+.009),yy=.036*u+.056*sign*(1+.29*u);
            const zz=.059-.013*u*u-.045*t;
            return v([xx,yy,zz]).applyQuaternion(rot).add(v([x,y,z])).toArray();
          });
          patch(R,0x701413,[rim(-1,0),rim(1,0)],s<0);
          for(const a of signs)patch(R,0x201e20,[rim(a,0),rim(a,1.85)],s*a<0);
          patch(L,0xcb251a,[rim(-.12,-.042),rim(.281,-.042)],s<0);
          mount(S,0xa9a79e,-.091,-.052,.057,.096,.027,.006,.003);
          mount(R,0xa52218,.071,-.387,.022,.19,.024,.008,.003);
        }
        continue;
      }
      // Saloon tail lamp, or the plain front panel used only by the bake.
      mount(R,black,0,0,rear?.005:.023,.39,old?.183:.141,rear?.068:.048,.013);
      if(rear) {
        mount(R,0x9b221c,0,0,.041,.369,.158,.016,.006);
        mount(L,0xfc3a10,.045,.012,.052,.242,.062,.01,.004);
        mount(S,0xc8c6b6,-.13,-.013,.05,.085,.071,.014,.004);
        if(!far){
          for(let j=-4;j<=4;j++)mount(R,0x88231c,.044+.024*j,-.044,.052,.003,.043,.01);
          mount(R,0xb23b25,.066,-.387,.022,.193,.027,.008,.004);
        }
      } else mount(S,0xbcbab3,0,0,.048,.362,old?.16:.124,.016);
    }
  }
  const runningGear=blocker?model:{...model,axle:axle+.021,street:true};
  // Copy the shared coachwork before fitting the two different sets of wheels.
  if(old&&far&&!blocker)driving(g,runningGear);
  const start=[R,S].map(k=>g.records.get(k)?.xyz.length??0);
  wheels(g,runningGear,R,S,far);
  // Keep the two front wheels in their existing draws. Each point carries
  // its horizontal arm from the steering axis in metres. Zero elsewhere.
  if(!blocker)for(const [j,key] of [R,S].entries()){
    const rec=g.records.get(key),arm=rec.arm=[];
    for(let i=start[j];i<rec.xyz.length;i+=3){
      const x=rec.xyz[i],z=rec.xyz[i+2];
      if(z>=0)continue;
      arm[i/3*2]=Math.round(32767*(x-Math.sign(x)*runningGear.axle));
      arm[i/3*2+1]=Math.round(32767*(z-runningGear.hubs[0]));
    }
  }
}

// Keep the same local frame across both sides of the cambered road. Only the bake
// copies and the street's solid data have roll baked in. The game rolls an instance.
function shape(model,s,roll) {
  const {name,w,h,half,axle,rad,hubs,pillars,cap,lip,track,crown}=model;
  const old=name==='saloon', centre=rad-.006;
  const box=(at,b,surface='steel',rot=orient(X,0))=>({kind:'box',part:0,a:v(at).applyQuaternion(roll).toArray(),b,
    turn:roll.clone().multiply(rot).toArray(),radius:0,surface});
  const panel=(a,b,y0,y1,width,depth=.054)=>{
    const angle=-Math.atan2(y1-y0,b-a);
    return box([0,(y0+y1)/2,(a+b)/2],[width,depth,.5*Math.hypot(y1-y0,b-a)],'glass',orient(X,angle));
  };
  const sill=old?.182:.189;
  const belt=z=>(old?.923:.991)+z*(old?.018:.065);
  const out=[
    box([0,.49,0],[w-.016,.49-sill-.007,half-lip-.005]),
    box([0,.354,0],[w-.031,.093,half-.017],'rubber'),
    box([0,.191,.017],[.703,.018,half-.16],'rubber'),
    box([0,.786,0],[w-.018,.064,half-.208]),
    box([0,.823,.352],[w-.021,.073,half-.591]),
    box([0,h-.065,(cap[0]+cap[2])/2],[w-track-.041,.048,(cap[2]-cap[0])/2-.003]),
    box([0,(h+.69)/2,(cap[0]+cap[2])/2],[w-track-.008,(h-.69)/2-.031,(cap[2]-cap[0])/2+.061],'glass'),
    panel(pillars[0],cap[0],belt(pillars[0])-.006,h-.076,w-.158,.062),
    panel(cap[2],pillars[2],h-.076,belt(pillars[2])-.011,w-.158,.062),
    panel(-half+.092,pillars[0],old?.753:.677,belt(pillars[0])-.031,w-.104,.061),
    panel(pillars[2],half-.089,belt(pillars[2])-.027,old?.874:1.017,w-.086,.055),
    box([0,old?.64:.652,half-lip+.008],[.156,.076,.012]),
    box([0,old?.754:.77,half-lip+.004],[.126,.013,.009]),
    box([0,.39,-half-.008],[.157,.066,.009]),
    box([0,old?.645:.498,-half+lip-.017],[old?.342:.488,.097,.014])
  ];
  // Slice the narrowing cabin across its height. Each nested rectangle ends just
  // inside the front and rear glass at this level, including the side pillars.
  for(let i=0;i<6;i++){
    const t=(i+.65)/6,front=mix(pillars[0],cap[0],t),back=mix(pillars[2],cap[2],t);
    const y=mix(old?.91:.96,h-crown-.027,t);
    const width=mix(w-.057,w-track-.025,t)+(old?.002:.023)*Math.sin(Math.PI*t);
    out.push(box([0,y,(front+back)/2],[width-.007,.061,(back-front)/2-.007],'glass'));
  }
  out.push(box([0,.796,half-lip-.082],[w-.119,.094,.073]));
  if(old)out.push(box([0,.878,.937],[w-.052,.06,1.035]));
  if(!old)out.push(box([0,.917,1.891],[.655,.047,.016]),box([0,.901,.773],[w-.044,.087,1.038]),box([0,1.004,1.31],[w-.089,.057,.569]));
  for(const j of signs) {
    if(model.name==='estate'){
      out.push(box([j*.606,h+.008,.487],[.023,.043,.89]));
      out.push(box([j*.669,.8,half-lip+.039],[.078,.193,.036]));
    }
    const y=belt(pillars[0])+.096,y1=h-crown-.043;
    // Three overlapping glass rectangles at the actual side rake.
    const rollSide=Math.atan2((track-.054),y1-.94);
    out.push({...box([j*(w-(track+.056)*.5),(y1+.905)/2,(cap[0]+cap[2])/2],
      [.036,(y1-.906)/2,(cap[2]-cap[0])/2+.045],'glass',orient(Z,j*rollSide))});
    for(const k of [0,2]){
      const front=k===0;
      const x0=w-.062,x1=w-track-.024;
      const point0=v([j*x0,belt(pillars[k]),pillars[k]]),point1=v([j*x1,y1,cap[k]]);
      const vec=point1.clone().sub(point0);
      out.push(box(point0.clone().lerp(point1,.5).toArray(),[.028,.5*vec.length(),.059],'glass',
        orient(Y,0).setFromUnitVectors(v(Y),vec.normalize())));
    }
    out.push(
      box([j*(w+.081),y,pillars[0]+.209],[.065,.046,.038]),
      box([j*(w-.031),y-.047,pillars[0]+.181],[.047,.042,.037]),
      box([j*(w+.005),name==='estate'?.742:.704,pillars[1]-.123],[.016,.033,.094]),
      box([j*(w+.001),.631,hubs[0]+.255],[.022,.062,.191]),
      box([j*(w+.005),old?.714:.802,pillars[2]-.295],[.016,.032,.107]),
      box([j*.578,old?.742:.898,half-lip+.034],[.175,.068,.014]),
      box([j*.578,.639,-half+lip-.056],[.179,.081,.019],'glass'),
    );
    for(const z of hubs)for(let i=0;i<4;i++)out.push(box([j*axle,centre,z],[.083,.114,rad-.019],'rubber',orient(X,Math.PI*i/4)));
  }
  return out;
}
for(const model of bodies) {
  const g=new Builder();
  for(const far of [false,true])build(g,model,far);
  for(const tag of [model.name+'_carPaint','coarse_carPaint',model.name+'_glass','coarse_glass'])enamel(g.records.get(tag));
  trim(g,model.name);
  await g.save('public/machines/'+model.name+'.glb');
  // Use the same plain occluder at each detail level. Small reflective
  // details and the extra shoulder rings cost no rebuild of the street bake.
  const blocker=new Builder();
  build(blocker,model,true,true);
  for(const s of signs){
    const roll=orient(Z,Math.atan(-.18*3.05*s/4.2**2));
    const key=model.name+(s<0?'Left':'');
    shapes[key]=shape(model,s,roll);
    const proxy=new Builder();
    for(const [name,r] of blocker.records){
      if(!name.startsWith('coarse_')||name.endsWith('_glass')||name.endsWith('_emitter'))continue;
      const out=structuredClone(r);
      for(const data of [out.xyz,out.n])for(let i=0;i<data.length;i+=3){
        v(data.slice(i,i+3)).applyQuaternion(roll).toArray(data,i);
      }
      proxy.records.set(name,out);
    }
    await proxy.save('art/machines/'+key+'.glb',{plain:true});
  }
}
export {bodies,shapes};
