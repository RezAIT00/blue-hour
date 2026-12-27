import { Color, DynamicDrawUsage, Frustum, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, Object3D, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { attribute } from 'three/tsl';
import type { GameContext, HazardModel, HazardSpec, MaterialId, PieceLayout, StreetPiece, SurfaceMaps, WorldModule } from '../../contracts';
import { drop, models, pendant, rotorPhase, stageSpan } from './motion';
import places from './placements.json';
import { TransformStream } from './history';
import { crossingFootprints, footprints, makeContact } from './contact';
import { Traffic } from './crossing';
import { meshCoverage } from './net';
import { numberBays, plateSheet, printPlates } from './plates';
import { parkingPose } from './parking';
import { turnedWheel } from './steering';

const registrations=numberBays(places);
const bays=places.map(p=>({p,...parkingPose(p)}));

type Batch = { mesh: InstancedMesh; stream:TransformStream; local: Matrix4; stationary: boolean; fields?:InstancedBufferAttribute; fieldsChanged?:boolean; tintChanged?:boolean; shown?:number };
type Fixed = { part: string; local: Matrix4; radius?:number };
type Fleet = { far:number; near:number; used:number; detailed:number };
type Vehicle = {
  piece:StreetPiece; matrix:Matrix4; contact?:Object3D; detach?:{ remove():void };
  body:string; far:string; registration:number; dc:number; ds:number; sin:number; fleet:Fleet; farFaces:number; extraFaces:number; paint:Color; shadows:Matrix4[]; lod:number; d2:number; candidate:boolean;
};
type Machine = {
  piece: StreetPiece; h: HazardSpec; model: HazardModel; pose: Matrix4[];
  local: Matrix4; fixed: Fixed[]; pin: number; previous:Matrix4[]; seen:boolean;
  failedAt?: number; fixture?: Group; bindings: {remove():void}[];
};

// Build supports once. X extends out to the street front, Y to the height of the sheave.
// The tackle is in metres even though the length of the jib depends on the survey.
function install(piece: StreetPiece, h: HazardSpec, model: HazardModel, layout: PieceLayout, ctx: GameContext): Machine {
  const a = h.anchor, s = h.side === 'right' ? 1 : -1;
  const mount = a?.x ?? layout.fronts[h.side];
  const road = ctx.street.roadHeight(h.at);
  const local = new Matrix4().makeTranslation(h.x, road - piece.entry.elements[13], piece.startDistance - h.at);
  const fixed: Fixed[] = [];
  function place(part: string, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
    const matrix = new Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z);
    fixed.push({ part, local:matrix });
    return matrix;
  }
  function span(from:Vector3,to:Vector3,radius=.017) {
    const along=to.sub(from);
    const across=new Vector3(-along.z,0,along.x).normalize();
    const up=new Vector3().crossVectors(across,along).normalize();
    fixed.push({part:'wire',radius,local:new Matrix4().makeBasis(along,up,across).setPosition(from)});
  }
  const pin = h.kind === 'hoist' ? h.y + drop(h) : Math.max(a?.y ?? 17.8, h.y + h.travel + 1.7);
  if (h.kind === 'hoist' || h.kind === 'gondola') {
    const tip = h.kind === 'hoist' ? 0 : -2.357 * stageSpan(h) * s;
    const family=h.kind==='gondola'?'roof':['derrick','lattice','knee'][h.seed%3]!;
    const arm = place(family, tip, pin, 0, mount - h.x - tip, 1, s);
    // A paired hazard may be as much as 1.2 m down the street from its window.
    if (h.kind === 'hoist' && a) arm.elements[2] = h.at - piece.startDistance - a.at;
    // Thin stays share the wire rasterisation with the crossing light.
    const point=(x:number,y:number,z:number)=>new Vector3(x/(family==='roof'?9.977:7.62),y,z).applyMatrix4(arm);
    for(const sign of [-1,1]) {
      if(family==='derrick') span(point(.096,.467,sign*.114),point(7.527,2.44,sign*.407),.028);
      if(family==='roof') {
        span(point(-.095,.395,sign*.085),point(9.977,1.932,sign*.382),.019);
        span(point(9.977,1.932,sign*.382),point(12.307,.292,sign*.076),.023);
      }
    }
    place('trolley', tip, pin, 0);
    if (h.kind === 'gondola') place('trolley', -tip, pin, 0);
  } else if (h.kind === 'scaffoldPole') {
    const foot = layout.kerb[h.side] + s * 0.385;
    const ground = { height:0, normal:new Vector3(), wetness:0, waterDepth:0, surface:'steel' as const };
    const z = piece.entry.elements[14] + piece.startDistance - h.at;
    const y = ctx.street.ground(foot,z,ground) ? ground.height - road : 0.068;
    const width = s * 1.48;
    place('scaffold', foot - h.x, y, 0, width, h.y - y, s);
    const tie = place('tie', foot - h.x + width, h.y, 0, mount - foot - width, 1, s);
    if (a) {
      tie.elements[1] = a.y - h.y;
      tie.elements[2] = h.at - piece.startDistance - a.at;
    }
  } else if (h.kind === 'trafficLight') {
    const wire = h.y + pendant(h);
    const at = h.at - piece.startDistance;
    const z = at < piece.length/2 ? at + 0.38 : at - piece.length - 0.38;
    // Go back to the nearest pair of facing corner piers. The kerbs turn away here.
    for (const side of ['left', 'right'] as const) {
      const x = (side === h.side ? mount : layout.fronts[side]) - h.x;
      // The centreline, including its sag, remains fixed when the raster
      // width increases in the distance. Give each span its own local axis.
      for(let j=0;j<10;j++) {
        const q=j*.1, r=(j+1)*.1;
        span(new Vector3(x*q,wire+.37*q*q,z*q),new Vector3(x*r,wire+.37*r*r,z*r));
      }
      const wall=new Matrix4().makeRotationY(-Math.atan2(z,x)).setPosition(x,wire+.37,z);
      fixed.push({part:'anchor',local:wall});
    }
  }
  const m: Machine = { piece, model, local, fixed, pin, h, pose: model.parts.map(() => new Matrix4()), bindings:[], seen:false,
    previous: Array.from({length:model.parts.length + fixed.length + (h.kind==='drone'?4:h.kind==='gondola'?2:0)},()=>new Matrix4()) };
  const kit = ctx.light.kit;
  if (kit && (h.kind === 'drone' || h.kind === 'hoist' || h.kind === 'tailLift')) {
    const fixture = m.fixture = new Group();
    fixture.name = h.kind + '.practicals';
    fixture.matrixAutoUpdate = false;
    const source = (x:number, y:number, z:number) => {
      const obj = new Object3D();
      obj.position.set(x,y,z);
      fixture.add(obj);
      return obj;
    };
    if (h.kind === 'drone') {
      m.bindings.push(kit.addLamp(source(0,-0.29,0.287),{color:[1,0.67,0.39], candela:5, radius:3.8}));
    } else if (h.kind === 'hoist') {
      m.bindings.push(kit.addLamp(source(-1.002,0.746,0.893),{color:[1,0.43,0.1], candela:0.78, radius:1.26}));
      m.bindings.push(kit.addLamp(source(1.002,-0.717,0.893),{color:[1,0.43,0.1], candela:0.78, radius:1.26}));
    } else {
      m.bindings.push(kit.addContact(source(0,-1.5,-3.23),1.05,3.14));
    }
  }
  return m;
}

/** One instance stream per model part, shared across all live blocks. No new mesh or pipeline on a block boundary. */
export function create(): WorldModule {
  let ctx: GameContext, traffic:Traffic;
  const nearParts:Record<string,string> = {head:'beacon',ledger:'sleeve',load:'cargo',chassis:'truck',airframe:'carrier',stage:'basket',deck:'platform',links:'arms',barrel:'pump',rod:'piston'};
  const proxyParts:Record<string,string> = {beacon:'head',sleeve:'ledger',truck:'chassis',carrier:'airframe',basket:'stage',platform:'deck',arms:'links',pump:'barrel',piston:'rod'};
  const byKind = new Map(models.map((m) => [m.kind, m]));
  const pool = new Group(), live: Machine[] = [], batches: Batch[] = [];
  const groups = new Map<string, Batch[]>();
  const parked: Vehicle[] = [], closest: Vehicle[] = [];
  const fleet = new Map<string,Fleet>();
  const shadow=makeContact(), net={baseColor:meshCoverage()};
  const travellingShade=crossingFootprints();
  let parkingChanged = true, fixedPatches=0;
  const frame=new Frustum(), viewProjection=new Matrix4();
  const standard=Math.tan(25*Math.PI/180);
  let focalScale=1, nearRange=26, detailedLorries=false;
  const base = new Matrix4(), body = new Matrix4(), work = new Matrix4(), packed = new Matrix4();

  const textures: Partial<Record<MaterialId, SurfaceMaps>> = {};
  const vehicleMaps: Partial<Record<MaterialId, SurfaceMaps>> = {};
  const looseProxies: Mesh['geometry'][] = [];
  const printed=new Set<string>();
  let sheet:ReturnType<typeof plateSheet>;
  function register(scene: Object3D, vehicle='') {
    scene.updateMatrixWorld(true);
    // The distant opaque trim shares a single draw. The old, separate primitives
    // are still used in the mirror, where they inherit their near materials.
    // The vehicle exporter uses one quantisation frame for the whole scene.
    const grouped=new Map<Mesh,Mesh['geometry']>(), absorbed=new Set<Mesh>();
    function combine(primary:string,other:string[]) {
      const main=scene.getObjectByName(primary);
      if(!(main instanceof Mesh))return;
      const parts=other.map(name=>scene.getObjectByName(name)).filter(o=>o instanceof Mesh);
      if(!parts.length)return;
      const geometry=mergeGeometries([main.geometry,...parts.map(o=>o.geometry)]);
      if(!geometry)return;
      grouped.set(main,geometry);
      looseProxies.push(main.geometry);
      for(const part of parts){absorbed.add(part);looseProxies.push(part.geometry);}
    }
    if(vehicle)combine('coarse_rubber',['coarse_aluminium']);
    else {
      combine('airframe_steel',['airframe_webbing','airframe_plastic']);
      combine('chassis_steel',['chassis_rubber']);
    }
    scene.traverse((object) => {
      if (!(object instanceof Mesh)||absorbed.has(object)) return;
      const [node, id] = object.name.split('_') as [string, MaterialId];
      if (!vehicle && node === 'coarse') return;
      const part = node === 'coarse' ? vehicle + 'Far' : node;
      const glow = id === 'emitter';
      const close = part === 'cargo';
      const line=part==='rope';
      const cab=part==='truck'||part==='chassis';
      const vehicleSurface=!!vehicle || (part==='crossing'&&(id==='glass'||id==='carPaint')) || (cab&&id!=='steel'&&!glow);
      const signal=part==='head'||part==='beacon'||part==='crossing';
      const optic=signal?'signal':'amber';
      const knit=id==='webbing'&&(part==='basket'||part==='stage');
      // Different geometry, one material wherever the surface and maps agree.
      const key = 'machines.' + (line ? 'suspension' : vehicleSurface ? 'vehicle.'+id :
        glow ? optic : knit ? 'net' : close&&id!=='steel'?'cargo.'+id:id);
      const params:Record<string,number>={color:0xffffff,local:1,roughness:.61};
      if(glow) {
        // Lens colour encodes a fraction of the same peak in every marker.
        Object.assign(params,{color:signal?0xffc78e:0xff9d4b,nits:signal?62:320,always:1});
      } else if (vehicleSurface) {
        // A single projection through each pane. An extra back face picked
        // up the blue sky again on the other side of the dark interior.
        if (id==='glass') Object.assign(params,{color:0x132522,roughness:.018,density:.475,wave:.0016,dirt:.03,normalScale:.29,tile:32});
        if (id==='carPaint') Object.assign(params,{roughness:.24,metalness:.16,coat:1,coatRoughness:.025,peel:.031,wet:.52,normalScale:.84,tile:32});
        if (id==='canvas') Object.assign(params,{wet:.41,roughness:.773,detail:.43,twoSided:1});
        if (id==='paper') Object.assign(params,{cutout:.42,twoSided:1,wet:.14});
        if (id==='rubber') Object.assign(params,{roughness:.62,wet:.29});
        if (id==='aluminium') Object.assign(params,{roughness:.154,metalness:.91});
        if (id==='chrome') Object.assign(params,{roughness:.028,metalness:1,detail:.01,wet:.1});
      } else if (id==='timber' && close) Object.assign(params,{normalScale:.63,wet:.14,roughness:.85});
      else if (knit) Object.assign(params,{cutout:.441,twoSided:1,wet:.51,roughness:.59,detail:.37});
      else if (id==='webbing') Object.assign(params,{wet:.1,roughness:.74,detail:.37});
      else if (id==='steel') Object.assign(params,{metalness:.35,roughness:.535});
      const maps=vehicleSurface?vehicleMaps[id]:close?textures[id]:knit?net:undefined;
      const material = ctx.materials.get({ key, id, instanced:true, params, maps });
      const numbered=key==='machines.vehicle.rubber';
      const trim=numbered||key==='machines.vehicle.aluminium';
      if(trim)material.positionNode=turnedWheel;
      if(numbered||key==='machines.steel'){
        if(!printed.has(key)){
          printPlates(material,sheet,numbered);
          printed.add(key);
        }
      } else if (!ctx.light.kit || glow) material.vertexColors = true;
      if (id==='glass') material.forceSinglePass=true;
      const count = part === 'prop' ? 128 : line?256:vehicle ? node === 'coarse' ? 64 : 6 : 32;
      if(line) {
        material.transparent=true;
        material.depthWrite=true;
        material.opacityNode=attribute('coverage','float');
      }
      const mesh = new InstancedMesh(grouped.get(object)??object.geometry, material, count);
      mesh.name = 'machines.' + part + '_' + id;
      if (vehicle) mesh.userData.stationary = true;
      if (id==='carPaint'||vehicle==='covered') {
        mesh.setColorAt(0,new Color(1,1,1));
        mesh.instanceColor!.setUsage(DynamicDrawUsage);
      }
      if (proxyParts[part]) {
        const proxy=scene.getObjectByName(proxyParts[part]+'_'+id);
        if(proxy instanceof Mesh)mesh.userData.coarse=proxy.geometry;
      }
      if (close || part === vehicle) {
        const coarse = scene.getObjectByName('coarse_' + id);
        if (coarse instanceof Mesh) mesh.userData.coarse = coarse.geometry;
      }
      // Suspension lines use one coverage value. Trim carries the plate
      // row and the three constants of the front axle rotation together.
      let fields:InstancedBufferAttribute|undefined;
      if(line||numbered||mesh.geometry.hasAttribute('_arm')) {
        const name=line?'coverage':'registration';
        const width=line?1:4;
        fields=new InstancedBufferAttribute(new Float32Array(count*width).fill(line?1:0),width);
        fields.setUsage(DynamicDrawUsage);
        mesh.geometry.setAttribute(name,fields);
        // Reflections replace the geometry but retain the full instance list.
        mesh.userData.coarse?.setAttribute(name,fields);
      }
      const stream = new TransformStream(count,!!vehicle);
      mesh.instanceMatrix = stream;
      mesh.count = 0;
      mesh.frustumCulled = !!vehicle;
      mesh.visible = false;
      mesh.castShadow = mesh.receiveShadow = !glow;
      const batch = { mesh, stream, fields, local:object.matrixWorld.clone(), stationary:!!vehicle };
      const list = groups.get(part) ?? [];
      list.push(batch);
      groups.set(part, list);
      batches.push(batch);
      pool.add(mesh);
    });
    if(vehicle)fleet.set(vehicle,{near:groups.get(vehicle)!.length,far:groups.get(vehicle+'Far')!.length,used:0,detailed:0});
  }

  function facesOf(part:string) {
    let triangles=0;
    for(const b of groups.get(part)!)triangles+=(b.mesh.geometry.index?.count??b.mesh.geometry.attributes.position!.count)/3;
    return triangles;
  }

  function put(part: string, transform: Matrix4, v?:Vehicle, previous=transform, alpha=1) {
    const list = groups.get(part)!;
    for (let i=0; i<list.length; i++) {
      const batch=list[i]!;
      const {mesh,local,stream,fields}=batch;
      const slot=mesh.count;
      if(fields&&v) {
        if(fields.getX(slot)!==v.registration||fields.getY(slot)!==v.dc||fields.getZ(slot)!==v.ds||fields.getW(slot)!==v.sin) {
          fields.setXYZW(slot,v.registration,v.dc,v.ds,v.sin);
          batch.fieldsChanged=true;
        }
      } else if(fields&&fields.itemSize===1&&fields.getX(slot)!==Math.fround(alpha)) {
        fields.setX(slot,alpha);
        batch.fieldsChanged=true;
      }
      const color=mesh.instanceColor;
      if(color && v && (color.getX(slot)!==Math.fround(v.paint.r)||color.getY(slot)!==Math.fround(v.paint.g)||color.getZ(slot)!==Math.fround(v.paint.b))) {
        mesh.setColorAt(slot,v.paint);
        batch.tintChanged=true;
      }
      // The meshopt decoder leaves the dequantising translation and scale on the node.
      stream.setSlot(slot,packed.multiplyMatrices(transform,local));
      if(stream.previous) {
        if(previous!==transform) packed.multiplyMatrices(previous,local);
        stream.setPrior(slot,packed);
      }
      mesh.count++;
    }
  }
  function move(m:Machine, index:number, part:string, now:Matrix4, alpha=1) {
    const previous=m.previous[index]!;
    put(part,now,undefined,m.seen?previous:now,alpha);
    previous.copy(now);
  }

  const radial=new Vector3(), resolution=new Vector2(), turnWire=new Matrix4().makeRotationZ(-Math.PI/2);
  // Cover three samples on the normal lens and a pair after a side cut.
  // A ten-sided tube loses up to 5% along its flats. Preserve apparent coverage
  // with partial opacity. The physical cable and both pin positions stay put.
  function strand(m:Machine,index:number,part:string,radius:number) {
    const camera=ctx.camera, e=work.elements, origin=ctx.originOffset;
    if(part==='wire')work.multiply(turnWire);
    const axis=4;
    const x=e[12]+origin.x+.5*e[axis], y=e[13]+origin.y+.5*e[axis+1], z=e[14]+origin.z+.5*e[axis+2];
    // The final camera pose is resolved later in the render order. Use
    // range so a side view followed by an axial view still covers the wire.
    const dx=x-camera.position.x,dy=y-camera.position.y,dz=z-camera.position.z;
    const target=3.29*Math.sqrt(dx*dx+dy*dy+dz*dz)/(resolution.y*camera.projectionMatrix.elements[5]);
    // One ten-sided unit rope, including the thin runs across the intersection.
    const visual=Math.max(radius,target), r=visual/.034;
    if(r!==1) work.scale(radial.set(r,1,r));
    // The temporal filter rejects a fully dark sample bracketed by bright
    // sky. Give it a wider low-alpha edge and retain enough contrast on
    // both sides of a moving wire. Close up the actual tube is opaque.
    move(m,index,'rope',work,Math.pow(radius/visual,.724));
  }
  // A lorry is eleven batches including the moving lift. Use the closest
  // lorry for all five parts and their copies so the same view never pays
  // for both sets of batches. Allow for the extra faces before parking.
  function lorryDetail() {
    const eye=ctx.camera.position, a=ctx.camera.matrixWorldInverse.elements;
    for(let i=0;i<live.length;i++){
      const m=live[i]!;
      if(m.h.kind!=='tailLift')continue;
      const e=base.multiplyMatrices(m.piece.entry,m.local).elements;
      const x=e[12],y=e[13]+m.h.y,z=e[14];
      const depth=-(x*a[2]+y*a[6]+z*a[10]+a[14]);
      if(depth>=-11&&(x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2<nearRange*nearRange)return true;
    }
    return false;
  }
  function draw(m: Machine, t: number) {
    const { piece, h, model, pose, fixed, local } = m;
    base.multiplyMatrices(piece.entry, local);
    const a=ctx.camera.matrixWorldInverse.elements,p=base.elements;
    const depth=-(p[12]*a[2]+p[13]*a[6]+p[14]*a[10]+a[14]);
    const visible=depth>=-11 && depth<=(ctx.quality==='low'?97:ctx.quality==='medium'?138:188);
    if(m.fixture)m.fixture.visible=visible;
    if(!visible){m.seen=false;return;}
    const origin=ctx.originOffset;
    base.elements[12]-=origin.x;
    base.elements[13]-=origin.y;
    base.elements[14]-=origin.z;
    model.pose(h, t, pose);
    if (m.fixture) {
      m.fixture.matrix.multiplyMatrices(base, pose[0]!);
      m.fixture.matrixWorldNeedsUpdate = true;
    }
    for (let i=0; i<pose.length; i++) {
      work.multiplyMatrices(base, pose[i]!);
      let part = model.parts[i]!;
      if (nearParts[part]) {
        const e = work.elements, eye = ctx.camera.position;
        const d2 = (e[12]+origin.x-eye.x)**2 + (e[13]+origin.y-eye.y)**2 + (e[14]+origin.z-eye.z)**2;
        if (h.kind==='tailLift'?detailedLorries:d2<nearRange*nearRange) part = nearParts[part]!;
      }
      if (part === 'rope'||part==='lead')strand(m,i,part,part==='rope'?.034:.031);
      else move(m,i,part,work);
    }
    for (let i=0; i<fixed.length; i++) {
      const f=fixed[i]!;
      work.multiplyMatrices(base,f.local);
      if(f.radius)strand(m,m.previous.length-fixed.length+i,f.part,f.radius);
      else put(f.part,work);
    }
    if (h.kind === 'gondola') {
      const start = pose[0]!.elements[13] + 0.54 * pose[0]!.elements[5];
      for (let i=-1; i<=1; i+=2) {
        work.makeScale(1, m.pin - start, 1).setPosition(i*2.357*pose[0]!.elements[0], start, 0).premultiply(base);
        strand(m,pose.length+(i>0?1:0),'cable',.015);
      }
    } else if (h.kind === 'drone') {
      body.multiplyMatrices(base, pose[0]!);
      const phase=rotorPhase(t,m.failedAt);
      for (let x=-1; x<=1; x+=2) for (let z=-1; z<=1; z+=2) {
        work.makeRotationY(x*z*phase + x + z).setPosition(0.505*x, 0.139, 0.361*z);
        move(m,pose.length+(x>0?2:0)+(z>0?1:0),'prop',work.premultiply(body));
      }
    }
    m.seen=true;
  }

  // A telephoto lens can look right past the cars next to it. Keep their
  // coarse versions for reflections, but spend detail on visible silhouettes.
  function inFrame(v:Vehicle,x:number,y:number,z:number,depth:number) {
    const van=v.body==='van'||v.body==='delivery', e=v.matrix.elements;
    const w=van?1.14:1.02, h=van?1.12:.88, l=v.body==='delivery'?3.49:van?2.74:v.body==='saloon'?2.43:v.body==='covered'?2.22:2.03;
    if(depth < -l) return false;
    for(let j=0;j<4;j++){
      const p=frame.planes[j]!, n=p.normal;
      const extent=w*Math.abs(n.x*e[0]+n.y*e[1]+n.z*e[2])
        +h*Math.abs(n.x*e[4]+n.y*e[5]+n.z*e[6])+l*Math.abs(n.x*e[8]+n.y*e[9]+n.z*e[10]);
      if(n.x*x+n.y*(y+h)+n.z*z+p.constant < -extent) return false;
    }
    return true;
  }

  // Static matrices are independent of origin changes. Use the pool transform so
  // the movement pass can recover the old camera even on the frame of a rebase.
  function parking() {
    const camera=ctx.camera, eye=camera.position, a=camera.matrixWorldInverse.elements;
    const cap=ctx.quality==='low'?2:ctx.quality==='medium'?3:5;
    const limit=ctx.quality==='low'?92:ctx.quality==='medium'?145:190;
    const origin=ctx.originOffset;
    // Equalise the apparent roof height at the change. Tall rear doors
    // can still fill a tenth of the screen where a saloon is distant.
    const range=23*focalScale, vanRange=32*focalScale;
    const through=traffic.fixture.visible && Math.abs(traffic.current.elements[12]+ctx.originOffset.x)<18;
    let faces=450000-(through?travellingShade.length*facesOf('contact'):0), draws=59; // one more draw for every contact together
    for(const body of fleet.values())body.used=body.detailed=0;
    for(let i=0;i<batches.length;i++){
      const b=batches[i]!;
      if(!b.stationary&&b.mesh.count){faces-=b.mesh.count*(b.mesh.geometry.index?.count??0)/3;draws--;}
    }
    frame.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem);
    let n=0;
    for (let i=0; i<parked.length; ++i) {
      const v=parked[i]!, e=v.matrix.elements;
      const x=e[12]+origin.x, y=e[13]+origin.y, z=e[14]+origin.z;
      const depth=-(x*a[2] + y*a[6] + z*a[10] + a[14]);
      v.d2=depth < -3.5 ? Infinity : (x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2;
      // All five contact patches remain under a distant vehicle.
      if(v.d2<=limit*limit) {
        faces-=v.farFaces;
        if(v.fleet.used++===0)draws-=v.fleet.far;
      }
      // The shoulder camera is resolved later. Keep the road ahead in
      // detail on a side-looking pass, ready to cut back to forward flight.
      const forward=Math.abs(a[10])<.55 && z<eye.z && v.d2<24*24;
      const cutoff=v.body==='delivery'||v.body==='van'?vanRange:range;
      v.candidate=v.d2<=limit*limit&&v.d2<=cutoff*cutoff&&(forward||inFrame(v,x,y,z,depth));
      if(!v.candidate)continue;
      let j=n;
      while(j>0&&v.d2<closest[j-1]!.d2) {
        if(j<cap) closest[j]=closest[j-1]!;
        j--;
      }
      if(j<cap) closest[j]=v;
      if(n<cap)n++;
    }
    // Only the first copy of a body needs a new set of draws. If its
    // last far copy disappears, reclaim those calls on the same frame.
    let budget=0;
    for(;budget<n;budget++){
      const v=closest[budget]!, body=v.fleet;
      const more=(body.detailed===0?body.near:0)-(body.detailed+1===body.used?body.far:0);
      if(more>draws||v.extraFaces>faces)break;
      body.detailed++;
      draws-=more;
      faces-=v.extraFaces;
    }
    const last=budget>0?closest[budget-1]!.d2:-1;
    for(let i=0; i<parked.length; ++i){
      const v=parked[i]!;
      const lod=v.d2>limit*limit?0:v.candidate&&v.d2<=last&&budget>0?2:1;
      if(lod===2)budget--;
      if(lod!==v.lod){v.lod=lod;parkingChanged=true;}
    }
    if(parkingChanged){
      for(let i=0; i<batches.length; ++i)if(batches[i]!.stationary)batches[i]!.mesh.count=0;
      for(let i=0; i<parked.length; ++i) {
        const v=parked[i]!;
        if(v.lod) {
          put(v.lod===2?v.body:v.far,v.matrix,v);
          for(let j=0;j<v.shadows.length;j++)put('contact',v.shadows[j]!);
        }
      }
      fixedPatches=shadow.count;
    }
    // The moving shadows share the last five slots of the same draw. Leave
    // every stationary vehicle and the rest of the contact stream in place.
    shadow.count=fixedPatches;
    if(through)for(let j=0;j<travellingShade.length;j++){
      put('contact',work.multiplyMatrices(traffic.current,travellingShade[j]!));
    }
  }

  const attached = new Map<number, StreetPiece>();
  function detach(id: number) {
    parkingChanged=true;
    attached.delete(id);
    for (let i=parked.length-1; i>=0; --i) if (parked[i]!.piece.id === id) {
      const v = parked[i]!;
      v.contact?.removeFromParent();
      v.detach?.remove();
      parked.splice(i,1);
    }
    for (let i=live.length-1; i>=0; --i) if (live[i]!.piece.id === id) {
      const m = live[i]!;
      for (const link of m.bindings) link.remove();
      m.fixture?.removeFromParent();
      live.splice(i,1);
    }
  }
  function attach(piece: StreetPiece) {
    if (attached.get(piece.id) === piece) return;
    if (attached.has(piece.id)) detach(piece.id);
    attached.set(piece.id, piece);
    for (const bay of bays) if (piece.block === bay.p.block) {
      const {p,x,yaw,steer}=bay;
      const body = p.body === 'panelVan' ? 'van' : p.body;
      const matrix = new Matrix4().multiplyMatrices(piece.entry,bay.matrix);
      const origin = ctx.originOffset;
      matrix.elements[12] -= origin.x;
      matrix.elements[13] -= origin.y;
      matrix.elements[14] -= origin.z;
      const paint=new Color(p.enamel);
      if(body!=='covered') {
        // The van carries a warm off-white factory finish in the mesh
        // (linear minimum .468). Keep 2% or more in each clean channel
        // after that tint. The dark families keep their original offsets.
        const low=Math.min(paint.r,paint.g,paint.b);
        const neutral=Math.max(paint.r,paint.g,paint.b)-low<.027;
        const floor=body==='van'||body==='delivery' ? (neutral?.108:.066) : (neutral?.052:.034);
        const lift=Math.max(0,floor-low);
        paint.addScalar(lift);
      }
      const far=body+'Far', proxy=facesOf(far);
      const v:Vehicle = {piece, matrix, body, far, paint,registration:registrations.get(p)??0,fleet:fleet.get(body)!,
        dc:Math.fround(Math.cos(yaw+steer)-Math.cos(yaw)),ds:Math.fround(Math.sin(yaw+steer)-Math.sin(yaw)),sin:Math.fround(Math.sin(steer)),
        farFaces:proxy+5*facesOf('contact'),extraFaces:facesOf(body)-proxy,
        shadows:footprints(body,piece.entry,x,-p.at,yaw,origin,steer),lod:0,d2:Infinity,candidate:false};
      parkingChanged=true;
      if (ctx.light.kit) {
        v.contact = new Object3D();
        v.contact.matrixAutoUpdate = false;
        v.contact.matrix.copy(matrix);
        v.contact.matrixWorldNeedsUpdate=true;
        pool.add(v.contact);
        v.detach = ctx.light.kit.addContact(v.contact,body==='van'||body==='delivery'?.98:.891,body==='van'||body==='delivery'?2.53:(body==='compact'||body==='estate')?1.891:body==='covered'?2.166:2.298);
      }
      parked.push(v);
    }
    const layout = piece.block ? ctx.layout.blocks[piece.block] : ctx.layout.crossings[piece.crossing!];
    for (const h of piece.hazards) {
      const model = byKind.get(h.kind);
      if (model) {
        const m = install(piece, h, model, layout, ctx);
        if (m.fixture) pool.add(m.fixture);
        live.push(m);
      }
    }
  }
  let unbind: (() => void) | undefined, unbindBreak: (() => void) | undefined;
  let struckDrone: number | undefined;
  return {
    name: 'machines', hazards: models,
    async init(c) {
      ctx = c;
      const [works, cargo, freight, van, saloon, compact, estate, covered, pine, normal, straps, label, rain, transfer] = await Promise.all([
        c.assets.gltf('machines/works.glb','first'),
        c.assets.gltf('machines/cargo.glb','first'),
        c.assets.gltf('machines/freight.glb','first'),
        c.assets.gltf('machines/panelVan.glb','first'),
        c.assets.gltf('machines/saloon.glb','first'),
        c.assets.gltf('machines/compact.glb','first'),
        c.assets.gltf('machines/estate.glb','first'),
        c.assets.gltf('machines/covered.glb','first'),
        c.assets.texture('machines/pine_c.ktx2','first',{srgb:true, repeat:true}),
        c.assets.texture('machines/pine_n.ktx2','first',{srgb:false, repeat:true}),
        c.assets.texture('machines/lash_c.ktx2','first',{srgb:true, repeat:true}),
        c.assets.texture('machines/dispatch_c.ktx2','first',{srgb:true}),
        c.assets.texture('machines/rain_n.ktx2','first',{srgb:false, repeat:true}),
        c.assets.texture('machines/brassfinch_c.ktx2','first',{srgb:true}),
      ]);
      textures.timber={baseColor:pine,normal};
      textures.webbing={baseColor:straps};
      textures.paper={baseColor:label};
      vehicleMaps.carPaint={normal:rain};
      vehicleMaps.glass={normal:rain};
      vehicleMaps.paper={baseColor:transfer};
      const contact={mesh:shadow,stream:shadow.instanceMatrix as TransformStream,local:new Matrix4(),stationary:true};
      pool.add(shadow);
      batches.push(contact);
      groups.set('contact',[contact]);
      sheet=plateSheet();
      register(works.scene);
      register(cargo.scene);
      register(freight.scene);
      const delivery = new Group();
      for(const part of [...van.scene.children]) if(part.name.startsWith('delivery')) {
        part.name=part.name.replace('deliveryFar_','coarse_');
        delivery.add(part);
      }
      register(delivery,'delivery');
      register(van.scene,'van');
      const moving = new Group();
      for(const part of [...saloon.scene.children]) if(part.name.startsWith('crossing_'))moving.add(part);
      register(moving);
      traffic=new Traffic(ctx);
      pool.add(traffic.fixture);
      register(saloon.scene,'saloon');
      register(compact.scene,'compact');
      register(estate.scene,'estate');
      register(covered.scene,'covered');
      pool.name = 'machines in world space';
      c.world.add(pool);
      // A restart can keep a dressed block but supply fresh entries and a different forced hazard.
      unbindBreak = c.events.on('broke', e => {
        if(e.what==='drone')struckDrone=e.hazard;
      });
      unbind = c.events.on('runReset', () => {
        struckDrone=undefined;
        for (const m of live) m.failedAt=undefined;
        for (const p of c.pieces) if (attached.has(p.id)) attach(p);
      });
    },
    async prepare(piece) {
      attach(piece);
      return new Group();
    },
    release: detach,
    simulate(_c,f) {
      // Game reports contact in this fixed step, even if no picture is due.
      if(struckDrone===undefined)return;
      for(let i=0;i<live.length;i++) {
        const m=live[i]!;
        if(m.h.id===struckDrone&&m.h.kind==='drone')m.failedAt??=f.time;
      }
      struckDrone=undefined;
    },
    render(_c, f) {
      pool.position.copy(ctx.originOffset);
      // The scale is tan(50° / 2) / tan(vertical field of view / 2).
      focalScale=standard*ctx.camera.projectionMatrix.elements[5];
      nearRange=focalScale*(ctx.quality==='low'?9:ctx.quality==='medium'?15:26);
      detailedLorries=lorryDetail();
      ctx.renderer.getDrawingBufferSize(resolution);
      resolution.y*=(ctx.light.fineness??1)*(ctx.quality==='low'?.6:ctx.quality==='medium'?.77:1);
      for(let i=0; i<batches.length; ++i) if(!batches[i]!.stationary) batches[i]!.mesh.count=0;
      for(let i=0; i<live.length; ++i) draw(live[i]!, f.time);
      if(traffic.pose(ctx,ctx.pieces))put('crossing',traffic.current,undefined,traffic.prior);
      parking();
      for(let i=0; i<batches.length; ++i) {
        const batch=batches[i]!;
        if(batch.stationary&&!parkingChanged&&batch.mesh!==shadow)continue;
        const mesh=batch.mesh;
        mesh.visible = mesh.count > 0;
        if(mesh.visible) {
          if(batch.stationary&&mesh!==shadow&&(batch.stream.changed||batch.shown!==mesh.count))mesh.computeBoundingSphere();
          if(batch.fieldsChanged)batch.fields!.needsUpdate=true;
          if(batch.tintChanged)mesh.instanceColor!.needsUpdate=true;
          batch.stream.publish();
          batch.fieldsChanged=batch.tintChanged=false;
          batch.shown=mesh.count;
        }
      }
      parkingChanged=false;
    },
    dispose() {
      unbind?.();
      unbindBreak?.();
      traffic?.dispose();
      for (const id of attached.keys()) detach(id);
      pool.removeFromParent();
      shadow.material.dispose();
      net.baseColor.dispose();
      sheet?.dispose();
      for (const { mesh } of batches) { mesh.dispose(); mesh.geometry.dispose(); if (mesh.name.startsWith('machines.cargo_')) mesh.userData.coarse?.dispose(); }
      for(const geometry of looseProxies)geometry.dispose();
      looseProxies.length=0;
      live.length = batches.length = 0;
      groups.clear();
      pool.clear();
    },
  };
}
