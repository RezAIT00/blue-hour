// Closed, colour-separated meshes for O3's offline room bakes. Local +Z is
// the view from the street. No textures, lights or runtime loader.
import { Document, NodeIO } from '@gltf-transform/core';
import { Color, Vector3 } from 'three';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const dir='art/objects/goods/', io=new NodeIO();
mkdirSync(dir,{recursive:true});
const swatch={
  walnut:0x66412c, oak:0x99653e, straw:0xd8ab67, wine:0x6a2024, page:0xf4deb0, indigo:0x24364c,
  pine:0x315347, linen:0xf5ead5, stone:0xa39984, leather:0x86452a, sole:0x241b16, lace:0xf0d9ae,
  terracotta:0xa15e3e, lightLeaf:0x7a975a, leaf:0x476338, shadeLeaf:0x2b4c39, dirt:0x3c2817,
  sage:0x829180, copper:0xa85732, slate:0x373c40, greenGlass:0x335141, amber:0x874622,
  fired:0xb84a2a, yellow:0xe2ae56, brass:0xc29246, parchment:0xf9e7bd, cream:0xeee0bf,
};
const parts=[];
const circle=n=>Array.from({length:n},(_,i)=>[Math.cos(i*2*Math.PI/n),Math.sin(i*2*Math.PI/n)]);
const rect=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]];
const bevel=[[-.44,-.5],[.44,-.5],[.5,-.408],[.5,.408],[.44,.5],[-.44,.5],[-.5,.408],[-.5,-.408]];
const xy=(ring,x,y,z,w,d,angle=0)=>ring.map(([u,v])=>[
  x+w*u*Math.cos(angle)+d*v*Math.sin(angle),y,z-w*u*Math.sin(angle)+d*v*Math.cos(angle)]);
function shell(material,rings) {
  const n=rings[0].length, pos=rings.flat(), idx=[];
  for (let r=0;r<rings.length-1;r++) for (let i=0;i<n;i++) {
    const a=r*n+i,b=r*n+(i+1)%n;
    idx.push(a,a+n,b,b,a+n,b+n);
  }
  const k=pos.length-n;
  for(let i=1;i<n-1;i++) idx.push(0,i,i+1,k,k+i+1,k+i);
  parts.push({material,pos,idx});
}
function box(material,x,y,z,w,h,d,angle=0) {
  shell(material,[xy(rect,x,y-h/2,z,w,d,angle),xy(rect,x,y+h/2,z,w,d,angle)]);
}
function round(material,x,z,n,profile) {
  shell(material,profile.map(([y,r])=>xy(circle(n),x,y,z,r,r)));
}
function books() {
  // Bound volumes with actual headbands, a visible page block and foiled rules.
  let x=0;
  for (const [i,w] of [.052,.035,.052,.043,.032,.06].entries()) {
    const h=[.254,.293,.282,.222,.26,.288][i], c=['indigo','walnut','wine','pine','straw','slate'][i];
    const z=.014*Math.sin(5*i), d=.163+.009*(i%3);
    box(c,x+w/2,h/2,z,w,h,d);
    box('page',x+w/2,h/2+.002,z-.005,w-.008,h-.002,d-.01);
    box(c,x+w/2,h/2,z+d/2,w-.002,h-.003,.012);
    for(const y of [h-.062,h-.042]) box(i===4?'wine':'straw',x+w/2,y,z+d/2+.006,w-.007,.005,.002);
    x+=w+.001;
  }
}
function cloth() {
  // A turned fold at the front of each sweater, small offsets in the pile.
  for(let i=0;i<4;i++) {
    const y=i*.056, x=.009*Math.sin(i*7), z=.014*Math.cos(i*3), a=.052*Math.sin(i*4.4);
    const c=['slate','sage','cream','wine'][i];
    shell(c,[[0,.94],[.012,1],[.039,1],[.056,.93]].map(([v,s])=>xy(bevel,x,y+v,z,s*.372,s*.268,a)));
    box(c,x,y+.024,z+.127,.286,.03,.022,a);
    box(i===2?'straw':'stone',x,y+.019,z+.1375,.27,.004,.003,a);
    box(c,x+.11,y+.027,z+.12,.079,.029,.039,a);
  }
}
function shoes() {
  // Shaped toe and instep, welt in a lighter colour, capped heel, three ties.
  const last=[[-.03,-.149],[.027,-.149],[.043,-.046],[.052,.041],
    [.054,.1],[.036,.141],[-.024,.148],[-.05,.118],[-.055,.047],[-.042,-.048]];
  for(const sign of [-1,1]) {
    const x=.067*sign,z=.008*sign,a=sign*.061;
    const ring=(y,s,d,offset=0)=>xy(last,x,y,z+offset,s,d,a);
    shell('sole',[ring(0,.94,.975),ring(.02,1,1)]);
    shell('leather',[ring(.02,1,1),ring(.046,.94,.95),ring(.073,.8,.73,-.033),ring(.098,.71,.42,-.082)]);
    shell('sole',[ring(.096,.596,.307,-.091),ring(.10,.586,.305,-.091)]);
    for(let k=0;k<3;k++) box('lace',x,.098-.0035*k,z-.033+.014*k,.066,.006,.007,a);
    box('walnut',x-.001,.064,z-.121,.049,.055,.011,a);
  }
}
function bottles() {
  for (const [x,z,h,r,glass] of [[-.084,-.02,.312,.036,'greenGlass'],[0,.019,.259,.039,'amber'],[.081,-.019,.29,.033,'greenGlass']]) {
    round(glass,x,z,8,[[0,r],[.61*h,r],[.71*h,.89*r],[.79*h,.4*r],[h-.009,.4*r]]);
    round('brass',x,z,8,[[h-.018,r*.452],[h,r*.444]]);
    // One narrow band of plain unprinted paper.
    round('parchment',x,z,8,[[.216*h,1.016*r],[.426*h,1.016*r]]);
  }
}
function plant() {
  round('terracotta',0,0,8,[[0,.078],[.019,.08],[.165,.112],[.169,.121],[.194,.121]]);
  round('dirt',0,0,8,[[.191,.114],[.196,.106]]);
  for(let i=0;i<10;i++) {
    const a=i*2.4, r=.123+.095*Math.sin(i*2.42)**2, h=.21+.206*Math.sin(i*1.96)**2;
    const m=i%3===1?'lightLeaf':i%3===2?'shadeLeaf':'leaf';
    // Diamond cross-section, ridged midrib, outer leaves arch over the rim.
    const leaf=(q,v,w,t)=>[[-w,0],[0,t],[w,0],[0,-t]].map(([b,u])=>
      [(q*r+u)*Math.sin(a)+b*Math.cos(a),.188+h*v,(q*r+u)*Math.cos(a)-b*Math.sin(a)]);
    shell(m,[leaf(.12,0,.006,.004),leaf(.35,.56,.028,.012),leaf(.68,.87,.045,.009),leaf(1,1,.003,.001)]);
  }
}
function chair() {
  const c='walnut';
  for(const sx of [-1,1]) for (const sz of [-1,1]) {
    shell(c,[xy(rect,.206*sx,0,.203*sz,.029,.029),xy(rect,.175*sx,.425,.172*sz,.04,.046)]);
  }
  shell('oak',[xy(bevel,0,.414,0,.445,.434),xy(bevel,0,.44,0,.459,.447),xy(bevel,0,.451,0,.436,.43)]);
  for (const s of [-1,1]) {
    box(c,0,.39,s*.17,.373,.052,.028);
    box(c,.17*s,.39,0,.028,.052,.327);
    box(c,.194*s,.166,0,.018,.024,.363);
    shell(c,[xy(rect,.175*s,.404,-.174,.041,.044),xy(rect,.191*s,.855,-.245,.038,.042)]);
  }
  for(let i=-3;i<=3;i++) {
    const x=i*.044;
    shell('oak',[xy(rect,x,.443,-.168,.021,.022),xy(rect,x,.801,-.228,.024,.023)]);
  }
  box(c,0,.801,-.239,.415,.083,.035);
  box(c,0,.83,-.232,.46,.045,.038);
  box('straw',0,.823,-.21,.357,.007,.009);
}
function lamp() {
  round('brass',0,0,11,[[0,.109],[.009,.115],[.026,.11],[.042,.069],[.052,.03]]);
  round('fired',0,0,10,[[.05,.026],[.082,.065],[.18,.089],[.261,.056],[.287,.025]]);
  round('brass',0,0,8,[[.28,.02],[.362,.015]]);
  round('linen',0,0,18,[[.341,.186],[.556,.11]]);
  round('straw',0,0,18,[[.337,.189],[.346,.188]]);
  round('brass',0,0,8,[[.55,.018],[.57,.014]]);
}
function check(part) {
  const edges=new Set();
  let volume=0;
  for (let i=0;i<part.idx.length;i+=3) {
    const tri=part.idx.slice(i,i+3), [a,b,c]=tri.map(id=>new Vector3(...part.pos[id]));
    volume+=a.dot(b.clone().cross(c))/6;
    assert(b.sub(a).cross(c.sub(a)).lengthSq()>1e-18);
    for(let j=0;j<3;j++) {
      const u=tri[j], v=tri[(j+1)%3];
      assert(!edges.has(u+' '+v));
      edges.add(u+' '+v);
    }
  }
  for(const e of edges) assert(edges.has(e.split(' ').reverse().join(' ')));
  if(volume<0)part.idx.reverse();
  assert(Math.abs(volume)>1e-10);
}
for (const make of [books,cloth,shoes,bottles,plant,chair,lamp]) {
  parts.length=0;
  make();
  const doc=new Document(), buf=doc.createBuffer(), mesh=doc.createMesh(make.name);
  doc.createScene().addChild(doc.createNode(make.name).setMesh(mesh));
  const accessor=(array,type)=>doc.createAccessor().setType(type).setArray(array).setBuffer(buf);
  const points=parts.flatMap(p=>p.pos);
  const min=[0,1,2].map(i=>Math.min(...points.map(v=>v[i]))),max=[0,1,2].map(i=>Math.max(...points.map(v=>v[i])));
  const offset=[(min[0]+max[0])/2,min[1],(min[2]+max[2])/2];
  let tris=0;
  const colors=[...new Set(parts.map(p=>p.material))];
  for (const name of colors) {
    assert(Object.hasOwn(swatch,name));
    const color=new Color(swatch[name]);
    const surface=doc.createMaterial(name).setBaseColorFactor([...color.toArray(),1])
      .setMetallicFactor(name==='brass'?.83:0).setRoughnessFactor(['amber','greenGlass','brass'].includes(name)?.26:.64);
    const verts=[],indices=[];
    for (const part of parts.filter(p=>p.material===name)) {
      check(part);
      const base=verts.length/3;
      for(const xyz of part.pos) verts.push(...xyz.map((x,i)=>x-offset[i]));
      indices.push(...part.idx.map(i=>i+base));
    }
    tris+=indices.length/3;
    mesh.addPrimitive(doc.createPrimitive().setMaterial(surface)
      .setAttribute('POSITION',accessor(new Float32Array(verts),'VEC3'))
      .setIndices(accessor(new Uint16Array(indices),'SCALAR')));
  }
  console.log(make.name,tris,'triangles',max.map((x,i)=>Math.round((x-min[i])*1000)).join(' x '),'mm');
  assert(tris<400);
  await io.write(dir+make.name+'.glb',doc);
}
