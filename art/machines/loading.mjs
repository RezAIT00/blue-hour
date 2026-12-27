import {skin} from './coach.mjs';
import {orient,v,Y,signs} from './geometry.mjs';

// Each leaf turns about the centre of the barrel on the outer pillar.
// Carry all surfaces of a handle, lamp or folded edge through the same
// rotation. The body stops, catches and rods remain on the fixed pillars.
const pin=s=>v([s*.792,0,2.644]);
const angle=s=>s*(s<0?1.821:1.713);
export const rotation=s=>orient(Y,angle(s));
export function swung(point,s) {
  const centre=pin(s);
  return point.sub(centre).applyQuaternion(rotation(s)).add(centre);
}
export function leaf(g,s,open,draw) {
  if(!open){draw();return;}
  const from=new Map();
  for(const [key,r] of g.records)from.set(key,r.xyz.length);
  draw();
  const n=v([0,0,0]),q=rotation(s);
  for(const [key,r] of g.records)for(let i=from.get(key)??0;i<r.xyz.length;i+=3){
    swung(n.fromArray(r.xyz,i),s).toArray(r.xyz,i);
    n.fromArray(r.n,i).applyQuaternion(q).toArray(r.n,i);
  }
}

export function lining(g,s,far) {
  const p=far?'coarse_plastic':'van_plastic',r=far?'coarse_rubber':'van_rubber';
  const face=(tag,col,x,y,z,w,h,d,round=0)=>g.box(tag,col,[x*s,y,z],[w,h,d],null,far?0:round);
  face(p,0x989b90,.391,1.296,2.573,.766,1.526,.066,.018);
  face(p,0x515755,.39,.919,2.53,.705,.688,.021,.01);
  face(p,0x6a756e,.39,1.646,2.532,.629,.591,.018,.008);
  if(far) {
    face(r,0x282c2a,.193,1.076,2.503,.23,.053,.04);
    face(p,0x9a2419,.113,.631,2.51,.112,.037,.012);
    return;
  }
  for(const x of [.061,.731]){
    face(r,0x262825,x,1.267,2.522,.012,1.284,.013);
    for(let j=0;j<5;j++)g.rod(p,0x393b38,[x*s,.667+j*.286,2.53],[x*s,.667+j*.286,2.518],.009,6);
  }
  face(r,0x282c2a,.193,1.076,2.503,.23,.053,.04,.009);
  face(p,0xaba9a0,.197,1.079,2.479,.136,.016,.019);
  face(p,0x9a2419,.113,.631,2.51,.112,.037,.012);
  face(p,0xdac99b,.431,1.766,2.52,.109,.047,.007);
  for(let i=0;i<5;i++)face(p,0x555e5a,.39,1.411+i*.032,2.522,.515,.013,.014);
}

export const packages=[
  [-.31,.604,.861,.714,.667,.683,0x574732],
  [-.22,1.271,.915,.515,.442,.419,0x735535],
  [.284,.604,1.616,.747,.559,.708,0x957453],
  [.294,1.163,1.639,.59,.403,.491,0xb28d5e],
  [-.373,.604,2.018,.503,.585,.591,0xb78d5a],
  [-.315,1.189,2.012,.365,.283,.387,0xa2835a],
];

// The open van uses the same floor and roof as the closed one. The light
// drops away quickly past the piles nearest the sill.
export function boxes(g,far) {
  const p=far?'coarse_plastic':'van_plastic',r=far?'coarse_rubber':'van_rubber';
  const box=(key,c,a,dim,round=0)=>g.box(key,c,a,dim,null,far?0:round);
  box(r,0x252726,[0,.559,1.218],[1.596,.055,2.672]);
  box(p,0x72604a,[0,.593,1.359],[1.548,.021,2.411]);
  box(p,0x282a29,[0,1.992,1.194],[1.606,.019,2.619]);
  for(const s of signs) {
    box(r,0x3c3d39,[s*.776,.698,1.698],[.215,.205,.927],.022);
    box(p,0x514f43,[s*.8,1.305,1.237],[.037,1.41,2.561]);
    box(r,0x181a1a,[s*.783,1.262,2.543],[.034,1.437,.09]);
    if(!far)for(const z of [.24,.98,1.76,2.31])box(p,0x464845,[s*.763,1.309,z],[.048,1.412,.067]);
  }
  for(const [i,[x,y,z,w,h,d,col]] of packages.entries()){
    const mid=y+h/2;
    box(p,col,[x,mid,z],[w,h,d],.008);
    const tape=(i%3===1?.054:.065), offset=(i%2?.023:-.033)*w;
    box(p,i%2?0x765737:0x9d7956,[x+offset,mid,z+d*.5],[tape,h,.003]);
    const cx=x+(i%3===1?-.244:.221)*w,cy=y+(.53+.103*(i%4))*h;
    const scale=i%3===0?1.19:i%2?.926:.817, skew=.096*Math.sin(i*7.1);
    const label=(key,c,u,v,l,b,dz)=>{
      const row=q=>[-1,1].map(s=>{
        const a=scale*(u+l*.5*s),t=scale*(v+b*.5*q);
        return [cx+a-skew*t,cy+t+skew*a,z+d*.5+dz];
      });
      skin(g,key,c,[row(-1),row(1)]);
    };
    label(p,i===4?0xcca564:0xe4dbb9,0,0,.101,.073,.002);
    if(far)continue;
    box(p,0x947554,[x+offset,y+h,z],[tape,.003,d]);
    label(r,0x494a47,-.018,.02,.041,.006,.003);
    label(r,0x79735f,-.009,.009,.059,.003,.003);
    label(r,0x686653,-.015,.002,.047,.003,.003);
    label(r,i===4?0x862e1a:0x494843,.031,.011,.016,.022,.003);
    for(let j=0;j<10;j++)label(r,0x433f3b,j*.0084-.038,-.017,.003+j%3*.0015,.016,.003);
  }
  if(!far)for(let i=0;i<12;i++)box(r,0x534332,[-.719+i*.13,.604,1.35],[.004,.002,2.407]);
}

export function opening(g,bake) {
  const c='coarse_carPaint';
  if(bake)g.box(c,0xb6c9ba,[0,2.063,1.119],[1.694,.146,2.901]);
  if(bake)g.box(c,0xb6c9ba,[0,1.251,.068],[1.844,1.638,.873]);
  for(const s of signs) {
    if(bake)g.box(c,0xb6c9ba,[s*.866,1.238,1.355],[.113,1.719,2.371]);
    leaf(g,s,true,()=>{
      g.box(c,0xb6c9ba,[s*.39,1.296,2.604],[.778,1.535,.028]);
      lining(g,s,true);
    });
  }
  boxes(g,true);
}
