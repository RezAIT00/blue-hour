import {
  BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, LatheGeometry, Matrix4,
  Mesh, Object3D, Quaternion, Vector2, Vector3, type Material,
} from 'three';
import type { GameContext, GroundHit, MovingLamp, StreetPiece } from '../../contracts';
import { crown, decodePosition, drawView, section, type Part } from './sections';
import { printing, residue } from './settle';
import { boardAt, lettered, slates } from './slates';
import places from './placements.json';
import vaultWest from './vaultWest.json';

const SPAN=22;
interface Slice { node:InstancedMesh; rows:Row[]; offsets:number[] }
interface Surface {
  levels?:BufferGeometry[];
  near: BufferGeometry;
  far: BufferGeometry;
  material: Material;
  decode: Matrix4;
  reach: number;
  foliage: boolean;
}
interface Row {
  node: InstancedMesh;
  surface: Surface;
  run:number;
  start: number;
  end: number;
}
interface Foot {
  anchor: Object3D;
  at: number;
  width: number;
  depth: number;
  shadow?: { remove(): void };
  shade?: Object3D;
  bulb?: MovingLamp;
}
interface Block {
  key: string;
  group: Group;
  rows: Row[];
  distant:Slice[];
  range:(shadow:Mesh|undefined,at:number,distance:number)=>void;
  feet: Foot[];
  piece: StreetPiece;
  shadow?: Mesh;
  scatter?: { node: InstancedMesh; originals: Matrix4[]; seed?: number };
}
const prints: Record<string, number[]> = {
  trolley:[.28,.27],dairy:[.204,.205],broom:[.164,.044],serviceBox:[.105,.12],
  tree:[.96,.61], planter:[.334,.334],
  parking:[.1,.1], postbox:[.454,.384], cone:[.251,.251], bicycleBlue:[.91,.199],
  newsbox:[.271,.27], evening:[.271,.27],
  hydrant:[.183,.183], crook:[.49,.49], cart:[.87,.51], bicycle:[.91,.199],
  oranges:[.343,.26], empties:[.343,.26], litter:[.36,.36], sacks:[.507,.283], cardboard:[.453,.374],
};
const vec = (r:number,h:number) => new Vector2(r,h);

/** Reuse the compressed vertices at both distances. Bring the far positions
 * into the coordinate system of the fine ones so that the same matrix works
 * for the reflection, the coarse street and the close street. */
function surface(model:Mesh, coarse:Mesh, material:Material, reach:number, foliage=false): Surface {
  const near = model.geometry, far = coarse.geometry;
  const toNear = model.matrixWorld.clone().invert().multiply(coarse.matrixWorld);
  decodePosition(far,toNear);
  if(near!==far)near.userData['coarse']=far;
  const levels=foliage&&near!==far?crown(near,far):undefined;
  return {near,far,material,decode:model.matrixWorld,reach,foliage,levels};
}
function chips() {
  const corners = [1,0,0, .4,0,.62, -.8,0,.46, -1,0,-.18, .2,0,-.57, .05,.58,.03];
  const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3));
  geo.setIndex([0,5,1, 1,5,2, 2,5,3, 3,5,4, 4,5,0]);
  geo.computeVertexNormals();
  return geo;
}

// The engine owns a separate transform for every visit, even when two
// visits are visible at once. Share fixed instance matrices and bounds.
// The grit alone has a different transform and bounds for each seed.
function instance(source:InstancedMesh,geometry:BufferGeometry,grit=false) {
  const node=new InstancedMesh(geometry,source.material,source.count);
  node.name=source.name;
  node.matrixAutoUpdate=false;
  node.castShadow=source.castShadow;
  node.receiveShadow=source.receiveShadow;
  node.layers.mask=source.layers.mask;
  if(!grit){
    node.instanceMatrix=source.instanceMatrix;
    node.boundingBox=source.boundingBox;
    node.boundingSphere=source.boundingSphere;
  }
  return node;
}

function repeat(source:Block):Block {
  const group=new Group();
  group.name=source.group.name;
  const feet=source.feet.map(({anchor,at,width,depth,shade})=>{
    const foot:Foot={anchor:anchor.clone(false),at,width,depth};
    if(shade)foot.anchor.add(foot.shade=shade.clone(false));
    group.add(foot.anchor);
    return foot;
  });
  const lookup=new Map<Row,Row>();
  let scatter:Block['scatter'];
  const rows=source.rows.map(row=>{
    const grit=row.node===source.scatter?.node;
    const node=instance(row.node,row.surface.near,grit);
    if(grit)scatter={node,originals:source.scatter!.originals};
    group.add(node);
    const copy={...row,node};
    lookup.set(row,copy);
    return copy;
  });
  const distant=source.distant.map(span=>{
    const node=instance(span.node,drawView(span.node.geometry));
    group.add(node);
    return {node,rows:span.rows.map(row=>lookup.get(row)!),offsets:span.offsets};
  });
  const shadow=source.shadow?.clone(false);
  if(shadow){
    shadow.geometry=drawView(shadow.geometry);
    group.add(shadow);
  }
  return {key:source.key,group,feet,rows,distant,shadow,scatter,range:source.range,piece:source.piece};
}

export function fixed(ctx:GameContext) {
  const surfaces=new Map<string,Surface>(), used=new Map<number,Block>();
  const stock=new Map<string,{source:Block;free:Block[]}>();
  let unbind:(()=>void)|undefined;
  const hit:GroundHit={height:0,normal:new Vector3(),surface:'pavement',wetness:0,waterDepth:0};
  const film=residue();
  const one=new Matrix4(), final=new Matrix4(), scale=new Vector3();
  function maps(name:string) {
    const tex=(key:string,srgb=false)=>ctx.assets.texture('objects/'+name+'_'+key+'.ktx2','first',{srgb});
    return Promise.all([tex('c',true),tex('n'),tex('orm')]);
  }
  async function source(name:string) {
    const {scene}=await ctx.assets.gltf('objects/'+name+'.glb','first');
    scene.updateMatrixWorld(true);
    return (part?:string)=>{
      const mesh=part?scene.getObjectByName(part):scene.getObjectByProperty('isMesh',true);
      if (!(mesh instanceof Mesh)) throw Error('No '+(part??'surface')+' in objects/'+name);
      return mesh;
    };
  }
  async function iron(name:string) {
    const [model,coarse,[baseColor,normal,orm]]=await Promise.all([source(name),source(name+'-far'),maps(name)]);
    const material=ctx.materials.get({
      key:'objects.'+name,id:'castIron',instanced:true,maps:{baseColor,normal,orm},
      params:name==='hydrant'
        ? {chips:0,dirt:.13,detail:.15,normalScale:.78,wet:.38,coat:.27,coatRoughness:.095,peel:.024}
        : {chips:0,dirt:.16,detail:.17,normalScale:.79,wet:.11},
    });
    surfaces.set(name,surface(model(),coarse(),material,name==='crook'?29:19));
  }
  async function yard() {
    const [mesh,[baseColor,normal,orm]]=await Promise.all([source('yard'),maps('yard')]);
    // A single finish page covers everything from the pitched canvas to
    // castings. Wetness on exposed steel is painted into the finish map.
    const material=ctx.materials.get({
      key:'objects.yard',id:'aluminium',instanced:true,maps:{baseColor,normal,orm},
      params:{local:0,detail:.41,wet:.05,normalScale:.79,twoSided:1},
    });
    // Normal rain settles on sky-facing triangles even when the wetness
    // multiplier is tiny. The cart and the tree each have a separate draw.
    // Let the finish map govern droplet highlights on leaves and canvas.
    const shelter=ctx.materials.get({
      key:'objects.shelter',id:'aluminium',instanced:true,maps:{baseColor,normal,orm},
      params:{local:0,detail:.41,wet:0,normalScale:.79,twoSided:1},
    });
    for(const name of new Set(places.map(p=>p.name))){
      if(name==='hydrant'||name==='crook'||name==='standpipe'||name==='vaultWest')continue;
      const reach=name==='tree'?28:name==='cart'?27:15;
      const finish=name==='cart'||name==='tree'?shelter:material;
      const base=surface(mesh(name),mesh(name+'Far'),finish,reach,name==='tree');
      if(name==='board'){
        for(const face of slates){
          const near=lettered(base.near,face),far=lettered(base.far,face);
          near.userData['coarse']=far;
          surfaces.set(face,{...base,near,far});
        }
      }else surfaces.set(name,base);
    }
  }

  async function init() {
    const lamp=places.find(p=>p.name==='crook')?.lamp;
    if (!lamp) throw Error('Missing photometry for the crook');
    const glass=new LatheGeometry([vec(0,-.147),vec(.035,-.14),vec(.078,-.112),vec(.114,-.072),
      vec(.14,-.018),vec(.152,.042),vec(.152,.054),vec(.148,.057),vec(.148,.073)],16);
    surfaces.set('globe',{near:glass,far:glass,reach:200,foliage:false,
      material:ctx.materials.get({key:'objects.crook.glass',id:'lampGlass',instanced:true,params:{kelvin:lamp.kelvin,nits:lamp.nits}}),
      decode:new Matrix4().setPosition(lamp.offset[0],lamp.offset[1],lamp.offset[2])});
    const grit=chips();
    surfaces.set('grit',{near:grit,far:grit,reach:8,foliage:false,material:ctx.materials.get({
      key:'objects.grit',id:'stone',params:{color:0x4b443a,roughness:.77},instanced:true,
    }),decode:one});
    await Promise.all([iron('hydrant'),iron('crook'),iron('standpipe'),yard()]);
    // The game publishes the whole opening street before this handler.
    // Only then can street.ground answer for both blocks and both crossings.
    unbind=ctx.events?.on('runReset',()=>{
      for(const piece of ctx.pieces) reserve(piece);
    });
  }

  function build(piece:StreetPiece,key:string) {
    const ground=printing(),up=new Vector3(0,1,0);
    const group=new Group(), feet:Foot[]=[], rows:Row[]=[];
    group.name='objects.'+key;
    const ox=piece.entry.elements[12], oy=piece.entry.elements[13], oz=piece.entry.elements[14];
    let scatter:Block['scatter'];
    const bins=new Map<string,{name:string;start:number;end:number;run:number;list:Matrix4[]}>();
    function add(name:string,at:number,m:Matrix4) {
      // A block split only where a repeat is too far apart to share a useful
      // bound. Avoid carrying a near lamp mesh 130 m down the whole street.
      const special=name==='globe'||name==='grit';
      const run=special||name==='tree'||name==='cart'||name==='crook'||name==='hydrant'||name==='standpipe'
        ?-1:Math.floor(at/SPAN);
      const stamp=special?name:name+':'+(run>=0?run+':'+Math.floor(at/5)+':'+Math.sign(m.elements[12]):Math.floor(at/25));
      let row=bins.get(stamp);
      if (!row) bins.set(stamp,row={name,start:at,end:at,run,list:[]});
      row.start=Math.min(row.start,at);
      row.end=Math.max(row.end,at);
      row.list.push(m);
    }
    for (const p of places) {
      if (p.block!==(piece.block??piece.crossing) || p.at>=piece.length) continue;
      const x=p.x,z=-p.at;
      if (!p.mounted && !ctx.street.ground(ox+x,oz+z,hit)) continue;
      const anchor=new Object3D();
      anchor.name=p.name+' contact';
      anchor.matrixAutoUpdate=false;
      // Sills and loading platforms use the building survey above the pavement.
      const y = p.mounted||p.name==='hawser'?p.y:hit.height-oy;
      anchor.matrix.makeRotationY(p.yaw).setPosition(x,y,z);
      if(p.name==='doormat'&&p.y<.15)anchor.matrix.multiply(new Matrix4().makeRotationX(.02));
      // The long fall is across Greene on the block and along Greene
      // at the corners. Keep both wheels and the prints on the same plane.
      const normal=hit.normal;
      const footName=p.name==='parkingShort'?'parking':p.name;
      if((piece.crossing||p.name==='cardboard') && normal.y>0 && footName!=='parking') {
        const align=new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(up,normal));
        anchor.matrix.premultiply(align).setPosition(x,y,z);
      }
      anchor.matrixWorldNeedsUpdate=true;
      const horizontal=p.name==='hawser'||p.mounted;
      ground.add(footName,x,y,z,p.yaw,horizontal?0:normal.y?-normal.x/normal.y:Math.sign(x)*.02,
        horizontal||!normal.y?0:-normal.z/normal.y);
      // The light bake uses a plain west casting. Use its exact transform
      // here without adding another mesh to the yard library.
      if(p.name==='vaultWest')anchor.matrix.multiply(new Matrix4().fromArray(vaultWest));
      add(p.name==='vaultWest'?'vault':p.name,p.at,anchor.matrix);
      if (p.name==='crook') add('globe',p.at,anchor.matrix);
      const print=prints[footName];
      if (!print) continue;
      const [width,depth]=print;
      group.add(anchor);
      const foot:Foot={anchor,width,depth,at:p.at};
      feet.push(foot);
      if(p.name==='cart'){
        // Same lamp glass as the street. The shade scatters the bulb down
        // over the worktop. Ride on the cart's socket across shifts.
        const source=foot.shade=new Object3D();
        source.position.set(-.145,1.841,.03);
        source.rotation.x=-Math.PI/2;
        anchor.add(source);
        const bulb=new Matrix4().makeScale(.226,.308,.226).setPosition(source.position);
        bulb.multiply(surfaces.get('globe')!.decode.clone().invert());
        add('globe',p.at,bulb.premultiply(anchor.matrix));
      }
      if(p.name!=='hydrant'&&p.name!=='crook'&&footName!=='parking'&&p.name!=='postbox')continue;
      // A few rough pieces of pointing at a socket, gravel on the wet side of
      // a loose object. Query the slope again so no stones hang above it.
      let state=Math.round(p.at*10331)^(p.block==='canalGrand'?5:7);
      const rnd=()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
      for(let i=0;i<(p.name==='hydrant'?8:4);i++) {
        const a=rnd()*Math.PI*2, r=.64+.35*rnd()**2;
        const dx=width*Math.cos(a)*r,dz=depth*Math.sin(a)*r;
        const gx=x+dx*Math.cos(p.yaw)+dz*Math.sin(p.yaw),gz=z+dz*Math.cos(p.yaw)-dx*Math.sin(p.yaw);
        if (!ctx.street.ground(ox+gx,oz+gz,hit)) continue;
        const s=.002+.007*rnd();
        add('grit',p.at,new Matrix4().makeRotationY(a+rnd()).scale(new Vector3(s,s,s)).setPosition(gx,hit.height-oy-.00045,gz));
      }
    }
    const sections=new Map<number,{row:Row;parts:Part[]}[]>();
    for(const {name,start,end,list,run} of bins.values()){
      const shape=surfaces.get(name==='board'?boardAt(piece.block,start):name)!;
      const node=new InstancedMesh(shape.near,shape.material,list.length);
      node.name='objects.'+name;
      node.matrixAutoUpdate=false;
      node.castShadow=node.receiveShadow=name!=='grit';
      if(name==='grit'){
        scatter={node,originals:list};
        if(ctx.light.kit)node.layers.set(ctx.light.kit.noMirrorLayer);
      }
      const parts:Part[]=[];
      for(let i=0;i<list.length;i++){
        final.multiplyMatrices(list[i],shape.decode);
        node.setMatrixAt(i,final);
        if(run>=0)parts.push({geo:shape.far,matrix:final.clone()});
      }
      node.computeBoundingSphere();
      node.computeBoundingBox();
      // Fit the irregular bundles and paired plates to their vertices
      // once at reset. Include both the close and reflected meshes.
      if(name==='vault'||name==='cardboard'){
        const sphere=node.boundingSphere!, v=new Vector3();
        const centre=node.boundingBox!.getCenter(new Vector3());
        // Viewed from pavement level or higher, a sphere through the
        // corners with its centre below grade fits the lower edge of
        // the view much more closely. Keep all corners in every view.
        if(name==='vault')centre.y-=.3*node.boundingBox!.getSize(v).length();
        let radius2=0;
        for(let i=0;i<list.length;i++){
          node.getMatrixAt(i,final);
          for(const geo of [shape.near,shape.far]){
            const pos=geo.getAttribute('position');
            for(let j=0;j<pos.count;j++)radius2=Math.max(radius2,
              v.fromBufferAttribute(pos,j).applyMatrix4(final).distanceToSquared(centre));
          }
        }
        sphere.set(centre,Math.sqrt(radius2)+.0001);
      }
      group.add(node);
      const row={node,surface:shape,start,end,run};
      rows.push(row);
      if(run>=0){
        if(!sections.has(run))sections.set(run,[]);
        sections.get(run)!.push({row,parts});
      }
    }
    const distant:Slice[]=[];
    for(const [run,list] of sections){
      const start=run*SPAN,end=Math.min(piece.length,start+SPAN);
      const sorted:Row[]=[],parts:Part[]=[],offsets=[0];
      for(const item of list.sort((a,b)=>a.row.start+a.row.end-b.row.start-b.row.end)){
        sorted.push(item.row);
        let total=offsets[offsets.length-1];
        for(const part of item.parts){total+=part.geo.index!.count;parts.push(part);}
        offsets.push(total);
      }
      const {geometry,decode}=section(parts,(start+end)*.5);
      // Sections use the exposed finish. Carts and trees keep their own
      // sheltered batches at both levels of detail.
      const node=new InstancedMesh(geometry,sorted[0].surface.material,1);
      node.name='objects.pavement';
      node.castShadow=node.receiveShadow=true;
      node.matrixAutoUpdate=false;
      node.setMatrixAt(0,decode);
      node.computeBoundingSphere();
      node.computeBoundingBox();
      group.add(node);
      // Keep submission order identical on every visit. The survey does
      // not necessarily list these sections from south to north.
      distant.push({node,rows:sorted,offsets});
    }
    const shadow=ground.mesh(film);
    if(shadow)group.add(shadow);
    return {key,group,rows,feet,piece,shadow,scatter,distant,range:ground.range};
  }
  function keyOf(piece:StreetPiece) { return (piece.block??piece.crossing)+':'+piece.length; }
  function reserve(piece:StreetPiece) {
    const key=keyOf(piece);
    let pool=stock.get(key);
    if(!pool){
      const source=build(piece,key);
      // The live road spans 342 m, just over a full cycle. Keep two
      // further views for a restart, a tier change or consecutive repeats.
      pool={source,free:[repeat(source),repeat(source),repeat(source),source]};
      stock.set(key,pool);
    }
    return pool;
  }
  function prepare(piece:StreetPiece) {
    // Standalone mesh inspection has no game events and supplies one
    // block at a time. A running game must already have packed every strip.
    const pool=unbind?stock.get(keyOf(piece)):reserve(piece);
    if(!pool)throw Error('Missing opening street for '+keyOf(piece));
    const block=pool.free.pop()??repeat(pool.source);
    // The fixed sockets survive a restart. Scatter only the small chips at
    // their feet, once on re-entry with a new seed, preserving ground contact.
    const grit=block.scatter;
    // Match the loading photograph down to the gravel on the starting block.
    // Subsequent visits to the block still use this run's seed.
    const opening=piece.startDistance<=0 && piece.startDistance+piece.length>0;
    const seed=opening?7950:piece.seed;
    if(grit && grit.seed!==seed) {
      let bits=grit.seed=seed;
      const random=()=>((bits=Math.imul(bits,1664525)+1013904223)>>>0)/4294967296;
      for(let j=0;j<grit.originals.length;j++) {
        final.makeRotationY(random()*Math.PI*2);
        const size=.54+random()*.79;
        final.scale(scale.setScalar(size)).premultiply(grit.originals[j]);
        grit.node.setMatrixAt(j,final);
      }
      grit.node.instanceMatrix.needsUpdate=true;
      grit.node.computeBoundingSphere();
      grit.node.computeBoundingBox();
    }
    block.piece=piece;
    used.set(piece.id,block);
    return block.group;
  }
  function release(id:number) {
    const block=used.get(id);
    if(!block)return;
    used.delete(id);
    for (const foot of block.feet) {
      foot.shadow?.remove();
      foot.shadow=undefined;
      foot.bulb?.remove();
      foot.bulb=undefined;
    }
    stock.get(block.key)!.free.push(block);
  }
  function render() {
    // Shots use a 36 mm horizontal field. A canopy 100 m away on the
    // 163 mm north camera is as large as one 17 m away in chase (28 mm).
    const zoom=Math.max(1,(ctx.camera.projectionMatrix?.elements[0]??1)*18/28);
    for (const {rows,feet,group,piece,distant,range,shadow} of used.values()) {
      const at=(group.parent?.matrix??piece.entry).elements[14]-ctx.camera.position.z;
      range(shadow,at,27*zoom);
      // With the long section shorter than twice the near reach, only
      // one end can be distant. Exchange rows for their coarse triangles
      // with a change of index range, never a vertex or instance upload.
      for(let j=0;j<distant.length;j++){
        const span=distant[j];
        const parts=span.rows,offsets=span.offsets;
        let head=parts.length,tail=0;
        for(let k=0;k<parts.length;k++){
          const {start,end,node,surface}=parts[k];
          const away=Math.abs(.5*(start+end)-at);
          node.visible=away<12.5*zoom;
          node.geometry=surface.near;
          if(!node.visible&&away<109*zoom){head=Math.min(k,head);tail=k+1;}
        }
        span.node.visible=head<tail;
        if(head<tail)span.node.geometry.setDrawRange(offsets[head],offsets[tail]-offsets[head]);
      }
      for(let i=0;i<rows.length;i++) {
        const {node,surface:s,start,end,run}=rows[i];
        if(run>=0)continue;
        const away=Math.max(start-at,at-end,0);
        node.visible=away<(s.reach===8?8:158);
        const reach=s.foliage?s.reach*zoom:s.reach;
        if(s.levels){
          const step=Math.max(0,Math.min(24,Math.round(12+3*(reach-away)/zoom)));
          node.geometry=s.levels[step];
        } else {
          const close=away<reach+(node.geometry===s.near?2:0);
          node.geometry=close?s.near:s.far;
        }
      }
      if (!ctx.light.kit)continue;
      for(let i=0;i<feet.length;i++) {
        const foot=feet[i], away=Math.abs(foot.at-at);
        if (foot.shade){
          if(away<17 && !foot.bulb)foot.bulb=ctx.light.kit.addLamp(foot.shade,
            {candela:52,radius:2.45,color:[1,.651,.35],cone:1.26});
          if(away>22 && foot.bulb){foot.bulb.remove();foot.bulb=undefined;}
        }
        if (away<19 && !foot.shadow)foot.shadow=ctx.light.kit.addContact(foot.anchor,foot.width,foot.depth);
        if (away>23 && foot.shadow){foot.shadow.remove();foot.shadow=undefined;}
      }
    }
  }
  function dispose() {
    unbind?.();
    for(const id of used.keys()) release(id);
    for(const {free} of stock.values())for(const block of free){
      block.shadow?.geometry.dispose();
      for(const {node} of block.rows)node.dispose();
      for(const span of block.distant){span.node.geometry.dispose();span.node.dispose();}
    }
    film.dispose();
    stock.clear();
    for(const {near,far,levels} of surfaces.values()) {
      if(levels)for(let i=1;i<24;i++)levels[i].dispose();
      near.dispose();
      if(near!==far)far.dispose();
    }
    surfaces.clear();
  }
  return { init,prepare,release,render,dispose };
}
