// A projecting material arm on double standards. The tower is built at its
// surveyed nominal dimensions. Only its bay width and lift height are normalised.
import {Builder,signs,v,orient,Y} from './geometry.mjs';
import {skin,line} from './coach.mjs';
const red=0xb02813,oxide=0x763c22,iron=0x393f43,zinc=0x969a98,dark=0x1b1c1e;
const b='ledger_steel', f='ledger_emitter', t='scaffold_steel';

import { marker, spill } from './marker.mjs';

const turn=2*Math.PI;
const zincTones=[0xabadab,0x797976,0x989993,0x777e81,0x878d8b,0xb3b2a9,0x898984,0x8a9393];
// Eight galvanised standards around a wider sleeve. Every mouth has an
// actual return and dark bore, including the end seen from below the street.
function bundle(g,far) {
  for(let j=0;j<=8;j++){
    const a=turn*(j+.09)/8, r=j===8?.038:.0254;
    const y=j===8?0:.067*Math.sin(a),z=j===8?0:.067*Math.cos(a);
    const left=j===8?-1.379:-1.333+.026*(.5+.5*Math.sin(5*j));
    const right=j===8?5.063:5.019-.023*Math.cos(5*j);
    const tint=zincTones[j%8];
    const ring=(x,radius)=>line(far?7:14,t=>[x,y+radius*Math.sin(turn*t),z+radius*Math.cos(turn*t)]);
    const length=right-left;
    const section=[left,left+.009,...line(far?1:15,u=>left+.02+u*(length-.04)),right-.009,right];
    skin(g,b,tint,(far?[left,right]:section).map(x=>ring(x,r)),true,
      (p,n,c)=>{
        const exposed=(y*n.y+z*n.z)/.067;
        const rust=Math.sin(71*p.x+13*j+8*n.y)*Math.sin(93*p.x+4*n.z+11*j);
        if(!far&&rust>.897)c.setHex(0x905230);
        c.multiplyScalar((.67+.28*exposed+.11*n.y)*(.89+.14*rust));
      });
    for(const sign of signs){
      const x=sign>0?right:left;
      if(far)g.rod(b,dark,[x,y,z],[x-sign*.008,y,z],r*.82,7,r*.82);
      else {
        skin(g,b,zinc,[ring(x,r),ring(x+sign*.0008,r-.0011),ring(x+sign*.0003,r-.0035)],sign>0);
        skin(g,b,iron,[ring(x,r-.0035),ring(x-sign*.089,r-.0035)],sign>0,
            (p,n,c)=>c.multiplyScalar(.2+.8*Math.exp(-Math.abs(p.x-x)*55)));
        g.rod(b,0x14171a,[x-sign*.084,y,z],[x-sign*.09,y,z],r-.003,12);
      }
    }
  }

  // Annealed tie wire follows the supporting tangents of the outer tubes.
  for(const [k,x] of [-.97,-.618,.91,2.537,3.67,4.54,4.855].entries()){
    if(far)g.rod(b,iron,[x-.018,0,0],[x+.018,0,0],.094,9,.094,true);
    else {
      for(let i=0;i<3;i++){
        g.ring(b,i===2?0x574c40:0x646665,[x+.006*i,0,0],.093,.0031,orient(Y,Math.PI*.5+.023*(2-i)),24,5);
      }
      for(const sign of signs){
        let p=[x+.006*sign,.042,.082];
        for(let n=1;n<=10;n++){
          const next=[x+.006+sign*.005*Math.cos(n*1.51)+n*.004,.042+sign*.005*Math.sin(n*1.51)-n*.004,.084+n*.0011];
          g.rod(b,k%2?oxide:iron,p,next,.0027,5,.0027,true);
          p=next;
        }
      }
    }
  }
  // Small bands of dirty reflective tape and the mounting strap of a
  // single two-faced safety lamp. The metal shows between the markings.
  for(const x of [-.446,.74,2.71,4.13]){
    const band=(offset,width,tint,r)=>{
      const row=u=>line(far?10:24,t=>[x+u+.01*Math.cos(turn*t),r*Math.sin(turn*t),r*Math.cos(turn*t)]);
      skin(g,b,tint,[row(offset),row(offset+width)],true,(p,n,c)=>c.multiplyScalar(.85+.15*Math.sin(p.x*84+n.y*2)));
    };
    band(-.108,.152,0xe89922,.094);
    band(-.075,.052,0xe4dbbf,.095);
  }
  g.rod(b,iron,[-.866,0,0],[-.795,0,0],.095,far?9:22,.095,true);
  for(const d of signs)marker(g,b,f,[-.832,0,d*.104],.132,.049,far,d<0);
  if(!far)spill(g,b,signs.map(d=>[-.832,0,d*.104]),.122,.044);

  // A wet rag folds round the projecting ends. Its torn corner is a
  // separate part on the same knot. Only that loose corner can move.
  const wrap=line(far?6:18,v=>line(far?18:52,t=>{
    const a=turn*t, radius=.0988+.0027*Math.sin(11*a+v*3)+.0017*Math.sin(5*v*Math.PI+3*a);
    return [-1.296+v*.25+.024*Math.sin(a*2+.8)*v+.005*Math.sin(a*7),radius*Math.sin(a),radius*Math.cos(a)];
  }));
  skin(g,b,0xbf2516,wrap,true,(p,n,c)=>{
    const binding=Math.exp(-Math.pow((p.x+1.243)/.016,2));
    const wrinkle=Math.sin(108*p.x+64*p.z+27*p.y);
    c.multiplyScalar((.72+.24*n.y+.14*wrinkle+.068*Math.sin(223*p.x+43*p.z))*(1-.68*binding));
  });
  if(!far)for(const x of [-1.249,-1.241])g.ring(b,0x503b2e,[x,0,0],.101,.0036,orient(Y,1.593),28,6);
}

// The loose end is tied to the underside of the bundle. Weight pulls
// the middle down. Folds open out towards the frayed edge in the breeze.
function rag(g) {
  const cloth=line(9,v=>line(15,u=>{
    const edge=(.017*Math.sin(33*u)+.008*Math.cos(81*u))*v**6;
    const a=3.99+.57*u+v*(.52+.84*u)+edge*4;
    const r=.103+.0019*Math.sin(18*u+3*v)+.0029*v;
    return [-1.235+v*(.149+.164*u)+edge,r*Math.sin(a),r*Math.cos(a)];
  }));
  for(const flip of [false,true])skin(g,'rag_webbing',0xc32411,cloth,flip,(p,n,c,[u,v])=>{
    c.multiplyScalar((.85+.13*Math.sin(u*24+v*4))*(1-.42*v));
    if(v<.025)c.multiplyScalar(1.38);
  });
}

export function scaffold(g) {
  bundle(g,false);
  rag(g);
  const lift=3.75,width=1.48,a=new Builder();
  const bar=(color,p,q,r=.03,n=10)=>a.rod(t,color,p,q,r,n,r,true);
  const box=(color,p,d)=>a.box(t,color,p,d);
  const xs=[0,width],zs=[-1.41,0,1.41];
  function clamp(x,y,z,dir){
    bar(iron,[x,y-.046,z],[x,y+.046,z],.054,10);
    const u=x+dir*.059;
    box(0x767a77,[u,y,z],[.057,.079,.139]);
    for(const s of signs)bar(oxide,[u,y,z+s*.045],[u+.048*dir,y,z+s*.045],.017,6);
  }
  for(const x of xs){
    const dir=x===0?1:-1;
    for (const z of zs){
      box(0x62503b,[x,.015,z],[.278,.03,.379]);
      box(iron,[x,.04,z],[.187,.02,.226]);
      bar(iron,[x,.05,z],[x,.292,z],.021);
      for(const y of [.151,.181,.211,.241])bar(zinc,[x,y,z],[x,y+.018,z],.034,8);
      box(oxide,[x,.251,z],[.145,.033,.063]);
      bar(zinc,[x,.264,z],[x,lift+.924,z]);
      bar(red,[x,lift+.888,z],[x,lift+.94,z],.034,9);
      for(const y of [1.888,3.407,lift+.418,lift+.871])clamp(x,y,z,dir);
      if(z===0)clamp(x,lift,z,-dir);
    }
    for(const y of [1.888,3.407,lift+.418,lift+.871])
      bar(y>lift?zinc:0x878b89,[x+dir*.059,y,-1.541],[x+dir*.059,y,1.541],.029);
    for(const s of signs){
      bar(zinc,[x+dir*.058,.476,1.41*s],[x+dir*.058,3.407,-s*1.41],.022);
      clamp(x,.476,s*1.41,dir);
    }
    bar(iron,[x-.047,1.940,0],[x+.153,1.940,0],.044,9);
  }
  // Through transoms support the deck planks. One special cradle keeps the pole
  // level under load and brings its reaction into the inside standard.
  for(const z of zs){
    for(const y of [1.828,3.464])bar(iron,[-.129,y,z],[width+.131,y,z],.035);
    if(z!==0)for(const y of [lift+.409,lift+.87])bar(zinc,[-.071,y,z],[width+.084,y,z],.027);
  }
  for(let i=0;i<7;i++){
    const x=.131+i*.203;
    box(i%2?0x8d7459:0x9b8064,[x,3.517,0],[.194,.051,2.928]);
    for(const z of [-1.36,0,1.36])bar(iron,[x,3.54,z],[x,3.546,z],.016,6);
  }
  for(const s of signs){
    box(0x385448,[.74,3.635,1.481*s],[1.538,.192,.047]);
    box(0x596d61,[.74,3.725,1.481*s],[1.55,.018,.052]);
    bar(iron,[0,lift-.067,s*.136],[0,lift+.083,s*.136],.04);
    box(iron,[0,lift+.109,s*.058],[.218,.036,.151]);
    bar(oxide,[0,lift+.127,s*.118],[0,lift+.149,s*.118],.021,6);
    a.box('tie_steel',zinc,[.5,0,s*.56],[1.029,.058,.059]);
    a.box('tie_steel',iron,[1,0,s*.56],[.051,.254,.184]);
    box(zinc,[width*.5,lift,s*.56],[width+.061,.045,.054]);
  }
  a.rail(t,iron,[0,2.651,0],[.363,lift-.1,0],.067,.065);
  const rec=a.records.get(t),normal=v([0,0,0]);
  for(let i=0;i<rec.xyz.length;i+=3){
    rec.xyz[i]/=width;rec.xyz[i+1]/=lift;
    rec.n[i]*=width;rec.n[i+1]*=lift;
    normal.fromArray(rec.n,i).normalize().toArray(rec.n,i);
  }
  g.records.set(t,rec);
  g.records.set('tie_steel',a.records.get('tie_steel'));
}

export function distantLedger(g){ bundle(g,true); }
