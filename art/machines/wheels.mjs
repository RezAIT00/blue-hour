// Cross-sections measured radially out from the axle. Shared road tyre, then
// either stamped steel with pierced vents or a swept split-spoke casting.
import { line, skin } from './coach.mjs';
import { CircleGeometry } from 'three';
import { signs, orient, Y } from './geometry.mjs';

export function wheels(g,{name,rad,axle,hubs,open=false,street=false,rolling=false},R,S,far=false) {
  const van=name==='van', old=name==='saloon';
  const hub=rad-(van?.008:.006), rim=old?.186:van?.204:.202;
  const scale=van?1:.799, turns=far?14:van?(open?28:32):40;
  const black=0x17191a, oxide=0x454342, rubber=0x242629;
  const phase=van?.315:old?.272:.414;
  for(const s of signs)for(const z of hubs) {
    const x=s*axle, angle0=z>0?phase:phase+2.41;
    const pt=(out,r,a=0)=>[x+s*out*scale,Math.max(0,hub+r*Math.sin(a)),z+r*Math.cos(a)];
    const drum=(key,col,a,b,r,count=turns,end=r,open=false)=>
      g.rod(key,col,[x+s*a*scale,hub,z],[x+s*b*scale,hub,z],r,count,end,open);
    const wrap=(key,col,profile,n=turns,decorate)=>{
      skin(g,key,col,profile.map(([out,r])=>line(n,t=>pt(out,r,Math.PI*2*t))),s>0,decorate);
    };
    const stud=(key,col,a,b,r,u,size,n=6,tip=size,open=false)=>
      g.rod(key,col,pt(a,r,u),pt(b,r,u),size,n,tip,open);
    if(rolling){
      // A polished, continuous wheel cover. The travelling car has no
      // separate wheel draw, so every feature is symmetric about the axle.
      const sides=20;
      const band=(color,a,b,start,end,shade=1)=>{
        wrap(S,color,[a,b],sides,(_p,n,c,[u,inner])=>{
          const angle=u*2*Math.PI, pitch=inner?start:end, radial=Math.sin(pitch);
          n.set(s*Math.cos(pitch),radial*Math.sin(angle),radial*Math.cos(angle));
          if(inner)c.multiplyScalar(shade);
        });
      };
      g.add(R,new CircleGeometry(rad,sides),black,pt(-.104,0),orient(Y,-s*Math.PI/2));
      band(black,[-.104,rad],[.087,rad],1.62,1.08,.44);
      band(rubber,[.087,rad],[.112,rim],1.08,-.22,.64);
      band(0xc5c3bc,[.112,rim],[.124,rim-.017],.98,-.43,.56);
      band(0x434343,[.124,rim-.017],[.061,.122],-.76,-1.39,1.46);
      band(0xc6c6c2,[.061,.122],[.133,.082],1.49,.46,.26);
      g.add(S,new CircleGeometry(.082,sides),0xc6c6c2,pt(.133,0),orient(Y,s*Math.PI/2),
        (p,n)=>n.set(p.x*5.4,p.y*5.4,.897).normalize());
      continue;
    }
    if(far){
      drum(R,black,-.104,.107,rad,street?18:14);
      drum(S,old?0x888887:0x949798,.108,.116,rim,12);
      drum(R,0x35363a,.116,.119,rim*.76,10);
      drum(S,0x858788,.12,.134,rim*.47,10,rim*.338);
      continue;
    }
    // A tread with longitudinal drainage channels, twin sidewall mould lines
    // and a flat spot. Darken at the inboard face and just above the ground.
    const tread=[[-.101,rim-.003],[-.113,rad-.071],[-.103,rad-.017],[-.084,rad],
      [-.043,rad],[-.04,rad-.008],[-.034,rad-.008],[-.031,rad],[.029,rad],
      [.032,rad-.009],[.039,rad-.009],[.042,rad],[.077,rad],[.091,rad-.004],
      [.105,rad-.017],[.117,rad-.04],[.12,rad-.067],[.117,rim+.037],
      [.118,rim+.034],[.117,rim+.031],[.11,rim+.008],[.111,rim-.003]];
    wrap(R,rubber,tread,turns,(p,n,col)=>{
      col.multiplyScalar((.32+.67*Math.min(1,p.y/.21))*(.73+.27*s*n.x));
    });
    if(!van) {
      for(let i=0;i<42;i++){
        const u=i*Math.PI/21+angle0;
        // Short raised ribs and the recessed channels continuing over the shoulder.
        skin(g,R,i%3?0x15181b:0x191b1d,[[.03,rad+.0006],[.086,rad-.0014],[.104,rad-.014],
          [.116,rad-.034]].map(([a,r],j)=>[pt(a,r,u+j*.018),pt(a,r,u+.014+j*.018)]),s>0);
      }
      for(let i=0;i<21;i++){
        const u=angle0+i*.048, r=rad-.071;
        const w=i%6===0?.012:.032;
        skin(g,R,0x2e3031,[[.1201,r-.001],[.1195,r+.009]].map(([a,r])=>[pt(a,r,u),pt(a,r,u+w)]),s<0);
      }
    }
    drum(R,black,-.098,.009,rim,22);
    const silver=old?0xb9b8b3:van?0x979a99:0xc0c1bb;
    wrap(S,silver,[[.005,rim-.004],[.098,rim-.003],[.114,rim+.002],[.12,rim+.001],
      [.122,rim-.005],[.116,rim-.009],[.09,rim-.018]],turns,(p,n,c)=>{
      c.multiplyScalar(.43+.54*Math.max(0,s*n.x));
    });
    wrap(S,oxide,[[.09,rim-.018],[.069,rim-.03],[.056,rim-.034]],turns);
    if(van||old){
      const count=van?12:10, edge=rim-.032, inner=van?.099:.089;
      // Perforations in the stamped steel. Exposed curved lips see the road,
      // the recess behind them sees the drum. No black decals on the outer face.
      drum(R,black,.008,.034,edge+.012,22);
      for(let i=0;i<count;i++){
        const a=angle0+i*Math.PI*2/count;
        const row=(out,r,opening)=>line(3,t=>pt(out,r,a+(2*t-1)*(1-opening)*Math.PI/count));
        skin(g,S,silver,[row(.056,edge,0),row(.076,edge-.008,.36),row(.089,edge-.022,.55),
          row(.107,inner+.012,.52),row(.113,inner,.15),row(.114,inner-.003,0)],s>0,
          (p,n,c)=>c.multiplyScalar(.52+.39*Math.max(0,s*n.x)));
      }
      if(old)wrap(S,0xc3c1b9,[[.088,edge+.016],[.102,edge+.016],[.108,edge+.009],
        [.104,edge+.004],[.076,edge-.002]]);
      drum(S,0x737877,.074,.114,inner,van?22:32);
      drum(S,0x777a78,.111,.138,.064,20,.052);
      drum(R,0x303236,.137,.142,.05,18,.044);
      if(old)drum(S,0xaeb0ae,.141,.145,.043,18,.038);
    } else {
      // Deep barrel and scalloped, two-tier brake rotor below the spokes.
      drum(S,0x606362,.015,.038,.144,36);
      drum(S,0x393939,.037,.041,.088,24);
      wrap(S,0x353735,[[.038,.131],[.039,.13],[.039,.124],[.038,.123]]);
      g.box(S,0x484a49,pt(.048,.119,.53),[.043,.101,.062],null,.011);
      drum(S,0x777979,.048,.108,.079,30,.067);
      drum(S,0x444648,.108,.119,.049,28,.045);
      drum(S,0x777878,.118,.12,.042,24,.039);
      for(let i=0;i<5;i++)for(const k of signs) {
        const a=angle0+2*Math.PI*i/5;
        const section=(r,out,spread,sweep,thickness)=>
          [[-.78,-1],[-1,-.63],[-1,-.3],[-.79,-.08],[.47,0],[.94,-.19],[1,-.78],[.78,-1],[-.78,-1]]
            .map(([p,d])=>pt(out+d*thickness,r,a+sweep+k*(r*.533+.045)+spread*p));
        skin(g,S,silver,[section(.046,.108,.281,.02,.04),section(.075,.116,.167,.079,.042),
          section(.116,.114,.097,.112,.038),section(.156,.105,.061,.165,.034),
          section(.182,.107,.062,.18,.036),section(.197,.115,.071,.181,.033)],s<0,
          (p,n,c)=>c.multiplyScalar(.37+.59*Math.max(0,s*n.x)));
      }
    }
    const lugs=van?6:5, lug=van?.083:old?.072:.058;
    for(let i=0;i<lugs;i++){
      const a=angle0+(i+(old||van?0:.53))*2*Math.PI/lugs;
      stud(R,black,.106,.117,lug,a,.015,8,.014);
      stud(S,van?0x8a8882:0x8e8c86,.116,.129,lug,a,.011,6,.009);
    }
    stud(R,black,.088,.124,rim-.021,angle0+2.08,.004,5);
  }
}
