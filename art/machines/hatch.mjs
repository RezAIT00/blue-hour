import {line,mix,skin} from './coach.mjs';

// The lens lies on the same curved metal as the latch and wraps onto the
// side panel. A single housing runs behind the lid and quarter apertures.
export function hatchLight(g,{R,S,L,end,side,zMax,turn,s,far}){
  const patch=skin.bind(null,g);
  const point=(u,t,d)=>{
    const high=.747+.069*u+(.058+.022*u)*t;
    const a=Math.max(0,(u-.813)/.187)*.752;
    const z=zMax-turn*(1-Math.cos(a));
    const p=a===0?end(high,s*mix(.561,1,u/.813)):side(s,z,high);
    p[0]+=s*d*Math.sin(a);
    p[2]+=d*Math.cos(a);
    return p;
  };
  const run=(t,d,a=.038,b=.964)=>{
    // More samples under the last two ribs, where both the crease in the
    // steel and the lens turn through the corner over just 60 mm.
    const stops=far?[0,.34,.68,.82,1]:[0,.16,.31,.46,.61,.74,.802,.823,.846,.87,.895,.92,.945,.97,1];
    return stops.map(u=>point(mix(a,b,u),t,d));
  };
  const rim=(h,d)=>{
    const edge=(u,t)=>point(.5+h*(u-.5),h*t,d);
    const n=far?4:12;
    return [...line(n,u=>edge(u,-1)),edge(1,0),...line(n,u=>edge(1-u,1)),edge(0,0),edge(0,-1)];
  };
  patch(R,0x1d1c1c,[rim(.956,.006),rim(1,.004),rim(1.023,-.003)],s>0);
  patch(R,0x701313,(far?[-.967,.968]:[-.967,-.583,-.321,-.069,.211,.626,.968]).map(t=>run(t,.006,0,1)),s<0);
  patch(L,0xd22519,(far?[-.196,.71]:[-.196,.057,.388,.71]).map(t=>run(t,.009)),s<0);
  patch(S,0xaaa99c,[run(-.822,.009,.073,.398),run(-.359,.009,.073,.398)],s<0);
  if(far)return;
  patch(S,0x8e5148,[rim(.95,.008),rim(.977,.006)],s>0);
  const rib=(a,b,t,colour)=>{
    const row=(v,d)=>line(8,k=>point(mix(a,b,k),v,d));
    patch(R,0x4d1411,[row(t-.018,.009),row(t,.012)],s<0);
    patch(S,colour,[row(t,.012),row(t+.033,.009)],s<0);
  };
  for(let j=0;j<6;j++)rib(.057,.94,-.164+j*.147,0xd45143);
  for(let j=0;j<3;j++){
    rib(.078,.393,-.792+j*.155,0xdaccab);
    rib(.434,.929,-.792+j*.155,0xb2422b);
  }
  // A dark split over the opening. It follows the same moving lid seam
  // where it disappears beneath the red shell.
  const joint=(offset,d)=>line(6,i=>{
    const v=i*2-1;
    return point(.583+.126*v+offset,v,d);
  });
  patch(R,0x211d1d,[joint(-.012,.0135),joint(.008,.0135)],s<0);
  patch(S,0x7b5d51,[joint(.009,.014),joint(.014,.009)],s<0);
}
