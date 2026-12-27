import { Matrix4, Object3D, Vector3 } from 'three';
import type { DeliverySpec, GameContext, HatchSpot, MaterialRequest } from '../../contracts';
import { helpers } from './helpers';
import { dispatch, polish } from './dispatch';
import { diffuser, hook, lanternMetal } from './lantern';
import { backdrop, blind, bulb, hem, interior, luminousMap, parcel, raisedSash, roller, tray } from './sash';
import type { Register } from './shop';

const TAGS=96, HATCHES=12;
// Window depths from O3, measured from the front of the masonry.
const shallow=/^(2-6|36|56|70|78|84-86|55|57-63|79|83-85) /;
const projecting=/^28-30 .*window [34]$/;
interface Seat {
  delivery: DeliverySpec | null;
  arrival: number;
  depth: number;
  front: number;
  lit: boolean;
  seen: number;
  light: Vector3;
  inside: Vector3;
  away: number;
}

export function lampSwing(seconds:number) {
  if (seconds<0 || seconds>=2) return 0;
  return .35*Math.sin(seconds*8.4)*Math.min(1,((2-seconds)/1.8)**2);
}
export function blindDrop(seconds:number) {
  const q=Math.max(0,Math.min(1,(seconds-1.2)/.38));
  return .056+q*q*(3-2*q)*.887;
}

function setWindow(rig:Seat,h:HatchSpot) {
  rig.front=projecting.test(h.name) ? .34:0;
  rig.depth=(shallow.test(h.name) ? .29:.41) - (/floor 1 /.test(h.name) ? .072 : 0);
}
export function pickups<T>(ctx: GameContext, batch: Register<T>, put: (b:T,m:Matrix4,key:number)=>void) {
  function mat(key:string,id:MaterialRequest['id'],params:Record<string,number>,maps?:MaterialRequest['maps']) {
    return ctx.materials.get({ key:'objects.'+key,id,instanced:true,params,maps });
  }
  const tools=helpers(ctx,batch,put);
  const finish=polish();
  const metal=mat('dispatch','brass',{color:0xf1c87e,local:1,roughness:1,metalness:1,wet:0,detail:.31},{orm:finish});
  const iron=mat('receiver','castIron',{color:0xffffff,metalness:.29,roughness:.33,wet:.34,chips:.12,dirt:.33});
  const wood=mat('wood','timber',{color:0xffffff,roughness:.55,wet:.08});
  const canvas=mat('shade','canvas',{color:0xffffff,wet:0});
  const shade=luminousMap(false), flame=luminousMap(true);
  // Emitter maps carry linear colour. The warm tint is in their texels.
  const wallMat=mat('room.wall','emitter',{nits:448,kelvin:2700,always:1},{emissive:shade});
  const bulbMat=mat('room.bulb','lampGlass',{nits:20000,kelvin:2700,always:1});
  const burner=mat('storm.light','lampGlass',{nits:1920,kelvin:1900,always:1},{emissive:flame});
  const tag=batch('token.brass',dispatch(),metal,new Matrix4(),TAGS);
  const part=(name:string,g:ReturnType<typeof raisedSash>,material=iron)=>
    batch('hatch.'+name,g,material,new Matrix4(),HATCHES);
  const frame=part('frame',raisedSash()), bar=part('hook',hook());
  const globe=part('burner',diffuser(),burner);
  const roll=part('roller',roller(),wood), rail=part('hem',hem(),wood);
  const fittings=[0,1,2,3].map(kind=>({
    floor:part('tray'+kind,tray(kind)), lantern:part('lantern'+kind,lanternMetal(kind),iron),
    curtain:part('blind'+kind,blind(kind),canvas),
  }));
  const shelves=[0,1,2].map(k=>part('room'+k,interior(k),wood));
  const wall=[0,1,2].map(k=>part('wall'+k,backdrop(k),wallMat));
  const pendant=part('bulb',bulb(),bulbMat), cold=part('cold',diffuser(),wood);
  const packageOnSill=part('parcel',parcel(),mat('wrapper','paper',{color:0xffffff,wet:.26}));
  const lamps=Array.from({length:4},()=>{
    const source=new Object3D();
    ctx.world.add(source);
    const light=ctx.light.kit?.addLamp(source,{candela:0,radius:8,color:[1,.226,.019]});
    return {source,light};
  });
  // In the kit radius is the limit of illumination, in metres. The room
  // pendant lights the approaching courier through the nearer open sash.
  const pendantSource=new Object3D();
  ctx.world.add(pendantSource);
  const spill=ctx.light.kit?.addLamp(pendantSource,{candela:0,radius:15,color:[1,.535,.232],cone:.74});
  const seats:Seat[]=Array.from({length:HATCHES},()=>({delivery:null,arrival:-1,seen:-1,lit:false,
    depth:0,front:0,light:new Vector3(),inside:new Vector3(),away:Infinity}));
  const m=new Matrix4(), local=new Matrix4(), anchor=new Matrix4(), swing=new Matrix4();
  let frameNo=0,windowId=0;
  // All parts of an address follow one measured lower sash. Only the painted
  // timber and fabric are resized. The lantern and parcel retain their scale.
  function place(item:T,x:number,y:number,z:number,w=1,h=1,d=1) {
    local.makeScale(w,h,d).setPosition(x,y,z);
    put(item,m.multiplyMatrices(anchor,local),windowId);
  }
  function draw(r:Seat, time:number, z:number) {
    const delivery=r.delivery!, {x,y,width:w,height:h}=delivery.hatch;
    windowId=delivery.id;
    const {floor,lantern,curtain}=fittings[Math.abs(windowId)%4];
    const sign=Math.sign(x), sill=ctx.street.roadHeight(delivery.at)+y-h*.5;
    const done=delivery.state==='done', missed=delivery.state==='missed';
    if (!done && !missed) r.arrival=-1;
    else if (r.arrival<0 || r.arrival>time) r.arrival=time;
    const elapsed=r.arrival<0?-1:time-r.arrival;
    const down=blindDrop(missed?elapsed+1.2:elapsed);
    r.lit=!missed && elapsed<1.2;
    anchor.makeRotationY(-Math.PI*.5*sign).setPosition(x-sign*r.front,sill,z);
    place(frame,0,0,0,w,h);
    place(floor,0,.055,0,Math.min(1.12,w-.06));
    // Down the street the reveal hides the shelf and the pendant.
    // Keep the lit backdrop, tray and lantern at any distance. A long
    // lens or an eye across the road still sees the full arrangement.
    const eye=ctx.camera.position, along=Math.abs(z-eye.z);
    const zoom=Math.max(1,(ctx.camera.projectionMatrix?.elements[0]??1)*18/28);
    const detailed=along<52*zoom || along<6.5*Math.abs(x-eye.x);
    place(curtain,0,.947*h,.031,w,h*down);
    if(detailed){
      place(roll,0,.954*h,.006,w);
      place(rail,0,(.947-down)*h,.029,w);
    }
    if (done) place(packageOnSill,0,.145,.29);
    if (r.lit || down<.92) {
      const pane=.013-r.depth;
      local.makeScale(w,h,(r.depth-.036)/.18).setPosition(0,0,pane);
      m.multiplyMatrices(anchor,local);
      const variant=Math.abs(delivery.id)%3;
      if (r.lit) {
        put(wall[variant],m,windowId);
        if(detailed)put(pendant,m,windowId);
      }
      if(detailed)put(shelves[variant],m,windowId);
    }
    const arm=sign*(w*.5+.039);
    place(bar,arm,h,0);
    local.makeTranslation(arm,h,.6);
    local.multiply(swing.makeRotationZ(lampSwing(elapsed)));
    local.multiply(swing.makeRotationY(sign*1.1));
    m.multiplyMatrices(anchor,local);
    put(lantern,m,windowId);
    if (r.lit) {
      put(globe,m,windowId);
      r.light.set(0,-.28,0).applyMatrix4(m);
      r.inside.set(sign*.092,h*.691,-1.18).applyMatrix4(anchor);
      r.away=r.light.distanceToSquared(ctx.camera.position);
    } else put(cold,m,windowId);
  }
  function lightNearest() {
    for(let j=0;j<lamps.length;j++) {
      const {source,light}=lamps[j];
      if (!light) continue;
      let nearest:Seat|undefined;
      for(let i=0;i<HATCHES;i++) {
        const r=seats[i];
        if (r.seen===frameNo && r.lit && r.away<(nearest?.away ?? Infinity)) nearest=r;
      }
      if(j===0&&spill) {
        spill.candela=nearest?465*Math.min(1,Math.max(0,(32-Math.sqrt(nearest.away))/10)):0;
        if(nearest){
          pendantSource.position.copy(nearest.inside);
          const side=Math.sign(nearest.delivery!.hatch.x);
          pendantSource.rotation.set(-.124,side*2.012,0,'YXZ');
        } else pendantSource.position.copy(ctx.camera.position);
      }
      if (nearest) {
        source.position.copy(nearest.light);
        nearest.away=Infinity;
      } else source.position.copy(ctx.camera.position);
      light.candela=nearest?9.5:0;
    }
  }
  const render=(time:number)=>{
    frameNo++;
    const {position,distance}=ctx.interpolated;
    let n=0;
    for (let j=0;j<ctx.pieces.length;j++) {
      const piece=ctx.pieces[j];
      if (piece.startDistance>distance+130) continue;
      if(piece.helpers.length)tools(piece,time,position.z+distance,distance);
      for (let i=0;i<piece.tokens.length;i++) {
        const t=piece.tokens[i];
        if (t.taken || n>=TAGS || t.at<distance-8 || t.at>distance+110) continue;
        // Hang about the eye in the strap. The lag runs down the row,
        // bounded to 30 degrees so that the number stays face on.
        const phase=1.8*time-.6*t.at;
        const turn=.451*Math.sin(phase)+.071*Math.sin(2.87*time-.32*t.at);
        const pitch=.103*Math.sin(phase-.71);
        m.makeRotationY(turn).multiply(swing.makeRotationX(pitch));
        const e=m.elements;
        m.setPosition(-.128*e[4],ctx.street.roadHeight(t.at)+t.y+.128*(1-e[5]),position.z+distance-t.at-.128*e[6]);
        put(tag,m,t.id);
        n++;
      }
      for (let i=0;i<piece.deliveries.length;i++) {
        const d=piece.deliveries[i];
        if (d.at<distance-12 || d.at>distance+130) continue;
        let chosen:Seat|undefined;
        for (let k=0;k<HATCHES;k++) {
          const r=seats[k];
          if (r.delivery===d) { chosen=r; break; }
          if (r.seen!==frameNo && (!chosen || r.seen<chosen.seen)) chosen=r;
        }
        if (!chosen) continue;
        if (chosen.delivery!==d) {
          chosen.delivery=d;
          chosen.arrival=-1;
          setWindow(chosen,d.hatch);
        }
        chosen.seen=frameNo;
        draw(chosen,time,position.z+distance-d.at);
      }
    }
    lightNearest();
  };
  render.dispose=()=>{
    pendantSource.removeFromParent();
    spill?.remove();
    finish.dispose();
    shade.dispose();
    flame.dispose();
    for(const lamp of lamps) { lamp.source.removeFromParent(); lamp.light?.remove(); }
  };
  return render;
}
