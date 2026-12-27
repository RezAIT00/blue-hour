// CPU audit of the actual silhouettes. A capsule around a post is not enough
// to check a spreading crown or the dip in the far side of an umbrella.
import {Quaternion,Vector3} from 'three';
import {NodeIO} from '@gltf-transform/core';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {profile,crossingAt,approach,BLOCKS,CROSSINGS} from './stations.mjs';
const io=new NodeIO(), all=new Map();
const points=JSON.parse(readFileSync('art/objects/placements.json'));
const boxes=[];
for(const p of points) {
  const {name,block,x,y,at,yaw}=p;
  let mesh=all.get(name);
  if (!mesh) {
    const d=await io.read('art/objects/'+name+'.glb');
    const prim=d.getRoot().listMeshes()[0].listPrimitives()[0];
    mesh=prim.getAttribute('POSITION').getArray();
    all.set(name,mesh);
  }
  const spot={height:0},cross=block in CROSSINGS;
  const length=(BLOCKS[block]??CROSSINGS[block]).length;
  let contactLow=Infinity,hit=0;
  const paths=approach.filter(platform=>platform.block===block&&platform.sign===Math.sign(x));
  const up=new Vector3(0,1,0), rotation=new Quaternion().setFromAxisAngle(up,yaw);
  const v=new Vector3();
  if(cross && name!=='parking' && name!=='parkingShort'){
    // Match the 4 cm ground samples of Street.ground at each corner.
    const height=(a,d)=>{
      assert(crossingAt(block,a,d,spot)&&spot.surface==='pavement');
      return spot.height;
    };
    const h=height(x,at),dx=height(x+.04,at)-h,dz=height(x,at+.04)-h;
    assert(Math.abs(y-h)<.0005,'Rebuild layout for '+name+' on '+block+' at '+at);
    rotation.premultiply(new Quaternion().setFromUnitVectors(up,new Vector3(-dx,.04,dz).normalize()));
  }else if(name==='cardboard'){
    rotation.premultiply(new Quaternion().setFromUnitVectors(up,new Vector3(-Math.sign(x)*.02,1,0).normalize()));
  }else if(name==='doormat'&&y<.15){
    rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),.02));
  }
  let low=Infinity,high=-Infinity,front=Infinity,back=-Infinity,ground=Infinity,top=-Infinity;
  for(let i=0;i<mesh.length;i+=3) {
    v.fromArray(mesh,i).applyQuaternion(rotation);
    const a=Math.abs(x+v.x),z=at-v.z,h=y+v.y;
    low=Math.min(low,a); high=Math.max(high,a);
    front=Math.min(front,z); back=Math.max(back,z);
    if(h-y<.14)contactLow=Math.min(contactLow,a);
    if(h<1.04&&!p.mounted && name!=='hawser'&&name!=='standpipe'){
      for(const path of paths)if(z>path.from&&z<path.end&&a>path.x)hit++;
    }
    if(cross) {
      crossingAt(block,a,z,spot);
      assert(spot.surface==='pavement',name+' off pavement at '+block+' '+at);
      const h=.06+.02*Math.min(a-4.2,3.42)*(1-Math.min(z,length-z)/CROSSINGS[block].pavement);
      assert(Math.abs(spot.height-h)<1e-5,name+' in corner ramp at '+block+' '+at);
    }
    top=Math.max(top,h); ground=Math.min(ground,h-(cross?spot.height:profile(a)));
  }
  if(hit>0)console.log(name+' meets a step at '+block+' '+at+' x '+x+' in '+hit+' vertices');
  if(contactLow<4.2&&!['leaves','gutter'].includes(name))console.log(name+' near kerb at '+block+' '+at+' x '+x+' nearest '+contactLow);
  assert(low>3,name+' enters flight line');
  assert(front>0&&back<length,name+' leaves piece '+block+' '+at);
  if(!p.mounted&&!['standpipe','hawser'].includes(name))
    assert(ground<.004,name+' floats by '+ground);
  const id=block+' '+name+' '+Math.sign(x)*at;
  boxes.push({id,block,low,high,front,back,top,side:Math.sign(x)});
}
for(const [i,b] of boxes.entries())for(const q of boxes.slice(0,i)) {
  if(b.side!==q.side||b.block!==q.block)continue;
  if([q,b].some(n=>/ (leaves|gutter) /.test(n.id)))continue;
  if([q,b].some(n=>n.id.includes(' broom '))&&[q,b].some(n=>n.id.includes(' dairy ')))continue;
  const overlap=Math.min(q.back,b.back)-Math.max(q.front,b.front);
  const across=Math.min(q.high,b.high)-Math.max(q.low,b.low);
  if(across>0&&overlap>0)console.log('check silhouettes',q.id,b.id,'overlap',overlap.toFixed(3),'m');
}
console.log(points.length,'placements,',all.size,'designs, min distance from centre',
  Math.min(...boxes.map(b=>b.low)).toFixed(3)+' m');
console.log('60–140 m on Canal to Grand',points.filter(p=>p.block==='canalGrand'&&p.at>=60&&p.at<=140).length);

if(process.argv.includes('--walk')){
  // Padded projected bounds. Include the entire crown and the folded fringes
  // of the awning on the cart so the result is safe for a raised umbrella.
  const arg=process.argv.indexOf('--walk');
  const x=Number(process.argv[arg+1]??5.16), half=Number(process.argv[arg+2]??.7);
  assert(half>0&&x-half>=4.2&&x+half<7.62,'Keep the walk on the pavement');
  for(const side of [-1,1]){
    const open=[];
    let start=60;
    const clear=at=>{
      if(at-start>=2)open.push([Math.ceil(start*10)/10,Math.floor(at*10)/10]);
    };
    for(const b of boxes.filter(b=>b.side===side&&b.block==='canalGrand'&&b.high>=x-half&&b.low<=x+half)
      .sort((b,c)=>b.front-c.front)){
      clear(Math.min(140,b.front-half));
      start=Math.max(start,b.back+half);
    }
    clear(140);
    console.log('Free of fixed street objects, x =',side*x,'m, radius',half,open);
  }
}
