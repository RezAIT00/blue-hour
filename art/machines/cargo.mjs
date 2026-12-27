// Two small freight cases lashed as one pick. node art/machines/cargo.mjs
import { Builder, signs, v, orient, along, mid, delta, Y, Z } from './geometry.mjs';
import { distant } from './rig.mjs';
import { marker, spill } from './marker.mjs';
import { BufferGeometry, Float32BufferAttribute, PlaneGeometry } from 'three';


const g = new Builder();
let number = 4099;
function rand() { number = (Math.imul(number,1664525)+1013904223)>>>0; return number/4294967296; }
const pine = 'cargo_timber', steel = 'cargo_steel', web = 'cargo_webbing', paper = 'cargo_paper';
const zinc=0xa3a097, iron=0x454b4d, dark=0x31312e, bronze=0xaf7a38;
const wax = [0xf6e8d7,0xfefaf1,0xebd9c4,0xd7bdaa,0xf3dcc1,0xdcc7ad];
const fresh = [0xfffee9,0xfffcf3,0xfffaf8,0xf6efde];
const old = [0xa78a75,0xb79a81,0x99785e,0xc9b6a7];
const pick = palette=>palette[Math.floor(rand()*palette.length)];

// Radius on the corner comes from two 45-degree arcs. Add samples to the flats where a cleat, web or
// plate crosses it. This is where most of the contact darkening belongs, not in a halo around the load.
function board(centre, size, color, rot=null, {bevel=0.004, cuts=[], shade, press}={}) {
  const half=size.map(x=>x/2), b=Math.min(bevel, ...half.map(x=>x*0.6));
  const grain = size.indexOf(Math.max(...size));
  const row=Math.floor(rand()*8), u0=rand(), uScale=rand()<.5?-.532:.532;
  const raw = [], normals=[], uv=[], index=[], brightness=[];
  const shape=half.map((h,i)=>[-h,-h+b,...(cuts[i]??[]).filter(p=>Math.abs(p)<h-b-.0003).sort((a,b)=>a-b),h-b,h]);
  for (let axis=0;axis<3;axis++) for(const sign of signs) {
    const u=(axis+1)%3, w=(axis+2)%3;
    const end=axis===grain, main=grain===w?w:u, cross=main===u?w:u;
    // The facing surface needs contact samples. Do not repeat the grid inside the cases.
    const visible=half[axis]===Math.min(...half) && sign*centre[axis]>=0;
    const simple=k=>[-half[k],-half[k]+b,half[k]-b,half[k]];
    const wide=visible||press?shape[u]:simple(u), tall=visible||press?shape[w]:simple(w);
    const start=raw.length/3;
    for(let j=0;j<tall.length;j++) for(let i=0;i<wide.length;i++) {
      const p=[];
      p[axis]=sign*half[axis];
      p[u]=wide[i]; p[w]=tall[j];
      const core=p.map((x,k)=>Math.max(-half[k]+b,Math.min(half[k]-b,x)));
      const n=v(p).sub(v(core)).normalize();
      const pt=v(core).addScaledVector(n,b);
      // The last few mm of the top and bottom arrises are crushed by the lifting strops.
      if (press) press(pt,n);
      const q=pt.toArray();
      const vScale=Math.min(1/1.67,0.109/size[cross]);
      uv.push(u0+q[main]*uScale, (row+0.5)/8 - q[cross]*vScale);
      raw.push(...q);
      normals.push(...n.toArray());
      const edge=1-Math.abs(n.getComponent(axis));
      const k=shade?shade(pt,n):1;
      brightness.push((end?0.64:1)*k*(1+edge*.32)*(0.97+.06*rand()));
      if(i&&j) {
        const d=start+j*wide.length+i,c=d-1,a=c-wide.length,bb=d-wide.length;
        if(sign>0)index.push(a,bb,d,a,d,c); else index.push(a,d,bb,a,c,d);
      }
    }
  }
  const geom=new BufferGeometry().setIndex(index);
  geom.setAttribute('position',new Float32BufferAttribute(raw,3));
  geom.setAttribute('normal',new Float32BufferAttribute(normals,3));
  geom.setAttribute('uv',new Float32BufferAttribute(uv,2));
  let nth=0;
  g.add(pine,geom,color,centre,rot,(_p,_n,c)=>c.multiplyScalar(brightness[nth++]));
}

function nail(pos, axis, r=.006) {
  const p=v(pos), n=v(axis);
  const end=(d)=>p.clone().addScaledVector(n,d).toArray();
  g.rod(steel,0x5a3922,end(-.0015),end(.0007),r*1.72,7,r*1.24);
  g.rod(steel,rand()>.53?0x858077:iron,end(.0006),end(.0019),r,8,r*.88);
}
function mark(pos,size,part,rotation) {
  const glyph = new PlaneGeometry(...size);
  g.add(paper,glyph,0xf3eee3,pos,rotation,(_p,_n,c,st)=>{
    if(part===0) {st[0]=.014+st[0]*.972;st[1]=.014+st[1]*.472;}
    else {st[0]=(part-1)*.5+.007+st[0]*.486;st[1]=.508+st[1]*.484;}
  });
}
const lamps=[];
function light(x,y,d) {
  const at=[x,y,d*.8701];
  marker(g,steel,'cargo_emitter',at,y<0?.136:.095,y<0?.038:.030,false,x>0&&y<0);
  lamps.push(at);
}

const xSling=.699;
const bandY=-.32;
const edges=[-.099,-.067,-.052,-.042,0,.042,.052,.067,.099];
const grip=x=>Math.max(0,Math.min(1,(.068-Math.abs(Math.abs(x)-xSling))/.019));
const compression=(x)=>.006*grip(x);
const endShade=(d)=>.35+.65*Math.min(1,Math.max(0,d/.052));
const hidden=(d,s=.034)=>1-.57*Math.exp(-Math.pow(Math.max(0,d)/s,2));
const beltCuts=signs.flatMap(s=>edges.map(x=>s*xSling+x));
const seam = (d,r=.016)=>1-.59*Math.exp(-Math.abs(d)/r);

function pallet() {
  // Side-entry forks. Three continuous bearers and a bottom skin keep the leading edge solid.
  for(const j of [-1,0,1]) {
    const z=j*.793;
    board([0,-.718,z],[2.24,.118,.132],pick(old),null,{
      cuts:[beltCuts,[-.043,.044]],
      shade:(p)=>seam(.061-Math.abs(p.y))*(.95-.36*grip(p.x)),
    });
    if(j) for(const x of [-1.04,-.825,-.534,-.126,.113,.51,.847,1.035]) {
      nail([x,-.72+(rand()-.5)*.045,j*.859],[0,0,j],.007);
    }
  }
  for (let i=0;i<13;i++) {
    const x=(i-6)*.172;
    for(const y of [-.7935,-.6425]){
      board([x,y,0],[.168,.033,1.72],pick(y<-.7?old:wax),null,{
        bevel:.0032,
        cuts:[[],[],[-.7,-.12,0,.12,.7]],
        shade:p=>seam(.086-Math.abs(p.x),.013),
        press:p=>{ if(y<-.7 && p.y<-.009)p.y+=compression(p.x+x)*.42; },
      });
    }
    for(const k of [-1,0,1]) nail([x+.036,-.81,k*.79],[0,-1,0]);
  }
  for(const sign of signs) for(const s of signs) light(s*1.002,-.717,sign);
}
function crates() {
  for(const half of signs) {
    const midX=half*.5525, h=1.433, low=-.625, high=low+h;
    const left=midX-.548,right=midX+.548;
    // Light-proof linings only show in the 3 mm joints.
    g.box(steel,0x2b1c13,[midX,.089,0],[1.068,1.401,1.652]);
    for(const sign of signs) {
      const facing=sign>0;
      const k=sign*half;
      const plankW=1.099;
      const first=midX-k*.397, last=midX+k*.397;
      const start=[first,-.501,sign*.856], finish=[last,.683,sign*.856];
      const dz=delta(start,finish);
      const diagonal=along(start,finish);
      // Front and back, ten boards high. Butt joints darken under the vertical stops and sloping brace.
      for(let i=0;i<10;i++) {
        const y=low+(i+.5)*h/10;
        const diagX=k*(y-.091)*.67;
        const cuts=[-.494,-.454,-.422,-.39,-.26,0,.26,.39,.422,.454,.494,
          ...[-.151,-.091,-.051,0,.051,.091,.151].map(e=>diagX+e),...edges.map(e=>half*xSling-midX+e)];
        const vCuts=[0,...[-.047,-.02,.02,.047].map(y0=>bandY-y+y0)];
        board([midX,y,sign*.839],[plankW,h/10-.003,.024],pick(i%3===1?fresh:wax),null,{
          bevel:.0031,cuts:[cuts,vCuts],
          shade:(p)=>{
            const dy=y+p.y, x=p.x;
            const d=Math.abs(x-k*(dy-.091)*.67)-.065;
            return Math.min(hidden(d), hidden(.443-Math.abs(x)),hidden(Math.min(dy+.507,.687-dy)),
              hidden(Math.abs(Math.abs(x+midX)-xSling)-.054,.018),hidden(Math.abs(dy-bandY)-.028,.022))
              *seam(h/20-Math.abs(p.y),.009);
          },
        });
      }
      // Set the cleat ends flush with the horizontal battens.
      board(mid(start,finish),[.102,dz.length(),.012],pick(fresh),diagonal,{
        bevel:.003,cuts:[[],[-.6,-.45,-.3,-.1,.1,.3,.45,.6]],
        press:(p)=>{p.y+=p.x*dz.x/dz.y;},
        shade:p=>endShade(dz.length()*.5-Math.abs(p.y)+.026),
      });
      for(const t of [.061,.28,.723,.935]) {
        const p=v(start).lerp(v(finish),t);
        nail([p.x,p.y,sign*.862],[0,0,sign]);
      }
      for(const x of [left+.055,right-.055]) {
        board([x,.091,sign*.856],[.11,1.184,.012],pick(fresh),null,{bevel:.003, cuts:[[],[-.53,.53]],shade:p=>endShade(.596-Math.abs(p.y))});
        for (const y of [-.463,-.078,.251,.626]) nail([x+(rand()-.5)*.041,y,sign*.862],[0,0,sign]);
      }
      for (const y of [-.566,.746]) {
        const upper=y>0;
        board([midX,y,sign*.856],[1.103,upper?.123:.117,.012],pick(fresh),null,{
          bevel:.003,
          cuts:[edges.map(x=>x+half*xSling-midX)],
          shade:p=>1-.57*grip(p.x+midX),
          press:p=>{p.z-=sign*compression(p.x+midX)*.8; if(upper && p.y>0)p.y-=compression(p.x+midX);},
        });
        for(const x of [-.504,-.332,.332,.504]) nail([midX+x,y+(rand()-.5)*.042,sign*.862],[0,0,sign]);
        if(upper) light(half*1.002,y,sign);
      }
      // A second routing slip faces the unloading crew. Clear the opposite diagonal.
      if(half<0)mark([-.318,facing?.477:-.132,sign*.852],[.352,.177],0,
        facing?orient(Z,-.038):orient(Y,Math.PI).multiply(orient(Z,.023)));
      if(facing && half>0) {
        mark([.219,.518,.852],[.141,.141],1,orient(Z,.012));
        mark([.381,.518,.852],[.141,.141],2,orient(Z,.012));
      }
    }

    for(let i=0;i<10;i++) {
      const y=low+(i+.5)*h/10;
      board([half*1.099,y,0],[.024,h/10-.003,1.7],pick(wax),null,{
        cuts:[[],[-.054,0,.054],[-.77,-.731,-.701,-.56,-.092,-.07,0,.07,.092,.56,.701,.731,.77]],
        shade:p=>Math.min(hidden(.728-Math.abs(p.z)),hidden(Math.abs(p.z)-.061),hidden(Math.min(y+p.y+.507,.687-y-p.y)),
          hidden(Math.abs(p.y+y-bandY)-.027,.018))*seam(h/20-Math.abs(p.y),.01),
      });
    }
    for(const z of [-.788,0,.788]){
      board([half*1.114,.091,z],[.012,1.184,.122],pick(fresh),null,{bevel:.003,cuts:[[],[-.542,.54]],shade:p=>endShade(.595-Math.abs(p.y))});
      for (const y of [-.439,-.1,.31,.641]) nail([half*1.12,y,z+(rand()-.5)*.062],[half,0,0]);
    }
    for(const y of [-.567,.746]) {
      board([half*1.114,y,0],[.012,.118,1.715],pick(fresh),null,{bevel:.003});
      for (const z of [-.795,-.079,.073,.801]) nail([half*1.12,y,z],[half,0,0]);
    }
    for(let i=0;i<7;i++) {
      const x=midX+(i-3)*.156;
      board([x,.796,0],[.153,.024,1.682],pick(wax),null,{
        bevel:.003, cuts:[edges.map(a=>a+half*xSling-x),[],[-.791,-.738,.738,.791]],
        press:p=>{p.y-=compression(x+p.x)*Math.max(0,(Math.abs(p.z)-.738)*10);},
        shade:p=>seam(.079-Math.abs(p.x),.019)*(1-.49*grip(x+p.x)*Math.min(1,Math.max(0,(Math.abs(p.z)-.68)*8))),
      });
    }
    mark([half*1.112,.358,half*.445],[.204,.204],2,orient(Y,half*Math.PI/2));
  }
}

// Bend a continuous web over a compressed board. Both cut edges roll over to the underside.
// The weave follows distance along the path even through the two corners.
function belt(x,z,c) {
  const path=[];
  const at=(y,r)=>path.push({p:v([x,y,r*z]),k:1,sleeve:1});
  for(let i=0;i<=8;i++) {
    const a=(i-8)*Math.PI/16;
    at(-.781+.03*Math.sin(a),.8335+.03*Math.cos(a));
  }
  at(-.76,.8635);
  at(-.371,.8635); at(-.345,.8667); at(-.295,.8667); at(-.27,.8635);
  at(.414,.8635); at(.74,.8635); at(.78,.8635);
  const s=Math.sign(x);
  const start=v([x,.794,z*.833]), end=v([s*.049,1.834,z*.038]);
  const a=v([x,.78,.8635*z]), b=v([x,.807,.8635*z]);
  const d=start.clone().lerp(end,.065);
  const cc=d.clone().addScaledVector(end.clone().sub(start),-.041);
  for(let i=1;i<=12;i++) {
    const t=i/12, u=1-t;
    const p=a.clone().multiplyScalar(u*u*u).addScaledVector(b,3*u*u*t).addScaledVector(cc,3*u*t*t).addScaledVector(d,t*t*t);
    path.push({p,k:1+t*t*.55,sleeve:1});
  }
  // The strap doubles back at the shackle. A separate dark sleeve protects the doubled end.
  for(const [t,k,sleeve] of [[.08,1.75,1],[.082,3.45,.22],[.086,3.75,.22],[.14,3.75,.22],[.141,1.95,1],
    [.147,1.9,1],[.149,2.1,1.46],[.152,2.1,1.46],[.154,1.9,1],
    [.78,1.9,1],[.79,2.1,1.46],[.793,2.1,1.46],[.795,1.9,1],[.802,1.9,1],[.804,3.9,.19],
    [.943,3.9,.19],[.945,2.4,1],[.99,2.8,1],[1.021,2.8,.6]]) {
    path.push({p:start.clone().lerp(end,t), k, sleeve});
  }
  const contour=[[-.053,-.002],[-.053,.002],[-.051,.0035],[-.046,.0035],[-.041,.0031],
    [0,.0034],[.041,.0031],[.046,.0035],[.051,.0035],[.053,.002],[.053,-.002],
    [.051,-.0035],[-.051,-.0035],[-.053,-.002]];
  const pos=[],uv=[],indices=[],shade=[];
  let length=0;
  for(const [j,{p,k,sleeve}] of path.entries()) {
    if(j) length+=p.distanceTo(path[j-1].p);
    const before=j?p.clone().sub(path[j-1].p).normalize():v([0,0,z]);
    const after=j+1<path.length?path[j+1].p.clone().sub(p).normalize():before.clone();
    const tangent=before.add(after).normalize();
    const width=v([1,0,0]).addScaledVector(tangent,-tangent.x).normalize();
    const normal=width.clone().cross(tangent).multiplyScalar(z);
    for(const [i,[dx,offset]] of contour.entries()) {
      const q=p.clone().addScaledVector(width,dx).addScaledVector(normal,k*offset);
      pos.push(q.x,q.y,q.z);
      uv.push(.5+dx/.106,length/.568);
      shade.push((Math.abs(dx)>.051?.48:1)*(offset<0?.62:1)*sleeve);
      if(i&&j) {
        const b=shade.length-1,a=b-1,k=a-contour.length,l=k+1;
        if(z>0) indices.push(k,l,b,k,b,a); else indices.push(k,b,l,k,a,b);
      }
    }
  }
  const mesh = new BufferGeometry().setIndex(indices);
  mesh.setAttribute('position',new Float32BufferAttribute(pos,3));
  mesh.setAttribute('uv',new Float32BufferAttribute(uv,2));
  mesh.computeVertexNormals();
  let i=0;
  g.add(web,mesh,c,[0,0,0],null,(_p,_n,col)=>col.multiplyScalar(shade[i++]));
}

function stitches(x,z) {
  const pos=[],uv=[],indices=[];
  // Lockstitch, with the thread dipping below the weave every 4 mm.
  function line(ax,ay,bx,by) {
    const len=Math.hypot(bx-ax,by-ay), count=Math.round(len/.0046), nx=(by-ay)*.00085/len, ny=(ax-bx)*.00085/len;
    for(let i=0;i<count;i++) {
      const k=pos.length/3, dx=(rand()-.5)*.00063;
      for(const [t,s] of [[i,-1],[i,1],[i+.85,1],[i+.85,-1]]) {
        pos.push(ax+(bx-ax)*t/count+s*nx+dx,ay+(by-ay)*t/count+s*ny,z*.86765);
        uv.push(.5,.51);
      }
      if(z>0) indices.push(k,k+1,k+2,k,k+2,k+3); else indices.push(k,k+2,k+1,k,k+3,k+2);
    }
  }
  for(const s of signs) {
    line(s*.031,.579,s*.031,.702);
    line(s*.031,.581,-s*.031,.701);
    line(-.031,.64+s*.062,.031,.64+s*.062);
  }
  const mesh=new BufferGeometry().setIndex(indices);
  mesh.setAttribute('position',new Float32BufferAttribute(pos,3));
  mesh.setAttribute('uv',new Float32BufferAttribute(uv,2));
  mesh.computeVertexNormals();
  g.add(paper,mesh,0xb96321,[x,0,0]);
}

function lashing() {
  // Continuous web under the pallet and up its two broad faces. The corners have separate chafe guards.
  for(const s of signs) {
    const x=s*xSling;
    const tape=s<0?0xf9fcff:0xffffff;
    const run=(a,b,w,d,c=tape)=>{
      g.box(web,c,mid(a,b),[w,delta(a,b).length(),d],along(a,b),.002,(p,n,col,uv)=>{
        uv[0]=.5+p.x/w;uv[1]=p.y/.568+.5;
        col.multiplyScalar(.94-.48*Math.abs(n.x));
      });
    };
    run([x,-.811,-.855],[x,-.811,.855],.106,.008);
    for(const z of signs) {
      // Shortest run over the outside of the stiffening rails, then a slight curve into the soft arris.
      belt(x,z,tape);
      for(const l of signs) {
        const cornerY=l>0?.803:-.803;
        for(const j of signs) {
          const dx=x+j*.054;
          g.box(steel,dark,[dx,cornerY-l*.037,z*.859],[.014,.09,.01],null,.002);
          g.box(steel,iron,[dx,cornerY,z*.818],[.014,.014,.083],null,.003);
        }

      }
      stitches(x,z);
    }
  }
  // Circumferential lower band to keep the two cases together. A zinc cam buckle on the road side.
  for(const s of signs) {
    g.box(steel,0x515a59,[0,bandY,s*.8635],[2.232,.046,.0028]);
    g.box(steel,0x515a59,[1.121*s,bandY,0],[.003,.046,1.717]);
    for(const j of signs) {
      g.box(steel,0x839592,[1.1226*s,bandY+j*.018,0],[.001,.002,1.717]);
      g.box(steel,0x839592,[0,bandY+j*.018,s*.865],[2.23,.002,.0008]);
    }
  }
  const z=.5;
  for(const j of signs) {
    g.box(steel,zinc,[-1.125,bandY+j*.032,z],[.01,.011,.126],null,.002);
    g.rod(steel,iron,[-1.123,bandY-.036,z+j*.049],[-1.123,bandY+.036,z+j*.049],.01,8);
  }
  g.box(steel,0x92918a,[-1.129,bandY,z],[.01,.055,.071],null,.003);
  for(let i=-2;i<=2;i++) g.box(steel,iron,[-1.134,bandY,z+i*.009],[.0014,.047,.002]);
}

function swivel() {
  // Drop forged bow, bronze safety latch, roller pin with retaining nuts, bearing and wire ferrule.
  g.ring(steel,iron,[0,1.846,0],.082,.023,null,32,9);
  g.ring(steel,bronze,[0,1.908,0],.07,.024,orient(Y,Math.PI/2),28,8,Math.PI*1.79);
  g.rod(steel,zinc,[0,1.867,.042],[0,1.936,.06],.013,8);
  for(const s of signs) {
    g.box(steel,0xb64a18,[s*.061,1.988,0],[.033,.146,.128],null,.011);
    g.rod(steel,iron,[0,1.956,0],[s*.101,1.956,0],.025,10);
    g.rod(steel,zinc,[s*.08,1.956,0],[s*.094,1.956,0],.038,6);
  }
  for(const [a,b,r,col] of [[2.016,2.063,.096,iron],[2.055,2.082,.098,bronze],[2.08,2.107,.077,iron],
    [2.106,2.123,.061,zinc],[2.12,2.191,.048,iron],[2.181,2.212,.043,zinc]]) {
    g.rod(steel,col,[0,a,0],[0,b,0],r,20);
  }
}
pallet();
crates();
// Keep only the large dispatch marks in the mirror, leaving out the millimetre stitches.
g.records.set('coarse_paper',structuredClone(g.records.get(paper)));
lashing();
swivel();
spill(g,pine,lamps,.112,.064);
spill(g,steel,lamps,.088,.032);
distant(g,true);
await g.save('public/machines/cargo.glb');
