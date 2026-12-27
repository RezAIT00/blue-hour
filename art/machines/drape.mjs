// The anonymous outer cloth alone, from MP's Covered Car (CC0, ASSETS.csv).
// Once per source change: place the official 1k glTF and its textures in
// out/S3/ref/covered_car and run node art/machines/drape.mjs. No external
// downloads for normal builds. The derived, unrolled drape is our input from then on.
import {NodeIO} from '@gltf-transform/core';
import sharp from 'sharp';
import {MeshoptSimplifier} from 'meshoptimizer';
import {Builder, v, signs, orient, X, Z} from './geometry.mjs';
import {line, skin} from './coach.mjs';
import {Color} from 'three';
import path from 'node:path';

const source='out/S3/ref/covered_car/', derived='art/machines/drape.glb';
const io=new NodeIO();
async function prepare() {
  const doc=await io.read(source+'covered_car_1k.gltf');
  const cloth=doc.getRoot().listNodes().find(n=>n.getName()==='covered_car').getMesh().listPrimitives()[0];
  const attr=key=>cloth.getAttribute(key).getArray();
  const pos=attr('POSITION'), normal=attr('NORMAL'), uv=attr('TEXCOORD_0');
  const map=async id=>sharp(source+'textures/covered_car_'+id+'_1k.jpg').removeAlpha().raw().toBuffer();
  const dif=await map('diff'),arm=await map('arm');
  const xyz=[],n=[],rgb=[];
  for(let i=0;i<pos.length/3;i++) {
    const a=3*i;
    const texel=coord=>Math.max(0,Math.min(1023,Math.floor(coord*1024)));
    const tex=(texel(uv[2*i])+texel(uv[2*i+1])*1024)*3;
    const tint=new Color().setRGB(dif[tex]/255,dif[tex+1]/255,dif[tex+2]/255,'srgb');
    tint.multiplyScalar((.37+.63*arm[tex]/255)*2.81*(.54+.46*Math.min(1,pos[a+1]/.48)));
    xyz.push(-pos[a]+.01,pos[a+1],-pos[a+2]-.014);
    n.push(-normal[a],normal[a+1],-normal[a+2]);
    rgb.push(tint.r,tint.g,tint.b);
  }
  const g=new Builder();
  await MeshoptSimplifier.ready;
  const full=cloth.getIndices().getArray();
  const [proxy]=MeshoptSimplifier.simplify(full,new Float32Array(xyz),3,1750*3,.02,['Prune']);
  for (const [name,triangles] of [['covered_canvas',full],['coarse_canvas',proxy]]){
    const record={xyz:xyz.slice(),rgb:rgb.slice(),n:n.slice(),uv:Array.from(uv),index:Array.from(triangles)};
    g.records.set(name,record);
  }
  await g.save(derived,{plain:true});
}

const hubs=[-1.28,1.293], axle=.716;
const spec={name:'covered',half:2.195,axle,hubs};
function wheels(g,key,far) {
  // Our own simple wheels behind the hem. Most of the outer metal and
  // the top shoulder of each tyre is hidden by cloth.
  for(const side of signs)for(const z of hubs){
    const at=(u,r=0,a=0)=>[(axle+u)*side,Math.max(0,.296+r*Math.sin(a)),z+r*Math.cos(a)];
    const strip=(color,stations)=>skin(g,key,color,stations.map(([dx,r])=>
      line(far?12:26,t=>at(dx,r,2*Math.PI*t))),side>0);
    const drum=(color,r,a,b,n=far?10:20)=>g.rod(key,color,at(a),at(b),r,n);
    strip(0x151818,far?[[-.082,.185],[-.086,.3],[.076,.3],[.089,.15]]:
      [[-.084,.149],[-.084,.279],[-.063,.3],[.053,.3],[.063,.298],[.081,.276],[.091,.239],[.086,.188],[.077,.172]]);
    drum(0x262522,.175,-.08,.063);
    strip(0x746d61,[[.064,.182],[.089,.18],[.079,.151],[.067,.143]]);
    drum(0x47423b,.13,.046,.084);
    if(!far)for(let i=0;i<8;i++){
      g.rod(key,0x101010,at(.082,.102,i*Math.PI/4),at(.085,.102,i*Math.PI/4),.019,7);
    }
  }
  g.box(key,0x131515,[0,.385,0],[1.462,.432,3.964]);
}
function boxes(roll) {
  const out=[];
  const add=(at,b,material='cloth',turn=orient(X,0))=>out.push({kind:'box',part:0,a:v(at).applyQuaternion(roll).toArray(),b,
    turn:roll.clone().multiply(turn).toArray(),radius:0,surface:material});
  add([0,.492,0],[.858,.339,2.153]);
  add([0,.826,.241],[.824,.109,1.846]);
  add([0,1.118,.463],[.74,.25,.776]);
  add([0,1.335,.433],[.676,.05,.621]);
  add([0,.952,1.315],[.761,.088,.404]);
  add([0,.905,-.796],[.777,.093,.371]);
  // Match the inclined sheets over the bonnet, windscreen and afterdeck.
  for(const [z0,y0,z1,y1,w] of [[-2.047,.783,-.888,.988,.792],[-.907,.989,-.223,1.404,.728],[1.102,1.391,2.127,.902,.739]]){
    add([0,(y0+y1)*.5-.091,(z0+z1)*.5],[w,.073,Math.hypot(z1-z0,y1-y0)*.5], 'cloth',orient(X,-Math.atan2(y1-y0,z1-z0)));
  }
  for(const s of signs)for(const z of hubs)for(let i=0;i<4;i++)
    add([s*axle,.296,z],[.074,.112,.282],'rubber',orient(X,i*Math.PI/4));
  return out;
}
async function cover() {
  const g=new Builder(),shapes={},blocker=new Builder();
  const doc=await io.read(derived);
  for(const node of doc.getRoot().listNodes()){
    const name=node.getName(),p=node.getMesh().listPrimitives()[0];
    const read=a=>Array.from(p.getAttribute(a).getArray());
    g.records.set(name,{xyz:read('POSITION'),n:read('NORMAL'),uv:read('TEXCOORD_0'),rgb:read('COLOR_0'),index:Array.from(p.getIndices().getArray())});
    if(name.startsWith('coarse')){
      // Retain the exact occupied volume already used for the light bake.
      const rec=g.records.get(name);
      blocker.records.set(name,structuredClone(rec));
      wheels(blocker,name,true);
      await MeshoptSimplifier.ready;
      const [proxy]=MeshoptSimplifier.simplify(new Uint32Array(rec.index),new Float32Array(rec.xyz),3,552*3,.033,['Prune','Permissive']);
      rec.index=Array.from(proxy);
      for(const z of hubs)for(const s of signs){
        g.rod(name,0x171717,[s*.631,.295,z],[s*.801,.295,z],.295,10);
        g.rod(name,0x665e58,[s*.792,.295,z],[s*.804,.295,z],.148,6);
      }
      g.box(name,0x131515,[0,.385,0],[1.462,.432,3.964]);
    } else wheels(g,name,false);
  }
  await g.save('public/machines/covered.glb');
  for(const s of signs) {
    const roll=orient(Z,Math.atan(-.18*3.05*s/4.2**2));
    const key='covered'+(s<0?'Left':'');
    const proxy=new Builder(),rec=structuredClone(blocker.records.get('coarse_canvas'));
    for(const data of [rec.xyz,rec.n])for(let i=0;i<data.length;i+=3)
      v(data.slice(i,i+3)).applyQuaternion(roll).toArray(data,i);
    proxy.records.set('coarse_canvas',rec);
    await proxy.save('art/machines/'+key+'.glb',{plain:true});
    shapes[key]=boxes(roll);
  }
  return shapes;
}
if(process.argv[1] && path.resolve(process.argv[1])===import.meta.filename)await prepare();
export {cover,spec};
