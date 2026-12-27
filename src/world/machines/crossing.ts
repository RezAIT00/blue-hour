import { Group, Matrix4, Object3D, Vector3 } from 'three';
import type { GameContext, GroundHit, StreetPiece } from '../../contracts';

// Signed distance along the cross street. S1 uses this same clock for
// the wet tyres. Even a stopped runner cannot approach the crossing car.
export function crossingX(seed:number,ahead:number) {
  return (seed&1?1:-1)*.64*(32-ahead);
}

export class Traffic {
  readonly fixture = new Group();
  private readonly links:{remove():void}[]=[];
  private readonly ground:GroundHit = {height:0,normal:new Vector3(),wetness:0,waterDepth:0,surface:'steel'};
  private id:number|undefined;
  private x=0;
  readonly prior=new Matrix4();
  readonly current=this.fixture.matrix;

  constructor(ctx:GameContext) {
    const f=this.fixture, kit=ctx.light.kit;
    f.name='cross street headlamps';
    f.matrixAutoUpdate=false;
    f.visible=false;
    if(!kit)return;
    for(const s of [-1,1]) {
      const lamp=new Object3D();
      lamp.position.set(.578*s,.633,-2.441);
      lamp.rotation.set(-.146,-s*.073,0);
      f.add(lamp);
      this.links.push(kit.addLamp(lamp,{candela:56,radius:9.6,cone:.53,color:[1,.776,.465]}));
    }
    const red=new Object3D();
    red.position.set(0,.69,2.5);
    f.add(red);
    this.links.push(kit.addLamp(red,{candela:1.4,radius:2.8,color:[1,.038,.009]}));
    this.links.push(kit.addContact(f,.873,2.31));
  }
  pose(ctx:GameContext,pieces:readonly StreetPiece[]) {
    const origin=ctx.originOffset;
    for(let i=0;i<pieces.length;i++){
      const p=pieces[i]!;
      if(p.crossing===null)continue;
      const at=p.startDistance+p.length/2, ahead=at-ctx.interpolated.distance;
      const x=crossingX(p.seed,ahead);
      if(Math.abs(x)>37.5)continue;
      const e=p.entry.elements, z=e[14]-p.length/2;
      const y=ctx.street.ground(e[12]+x,z,this.ground)?this.ground.height:ctx.street.roadHeight(at);
      const cut=this.id!==p.id||Math.abs(this.x-x)>1;
      this.prior.copy(this.current);
      this.current.makeRotationY(p.seed&1?-Math.PI/2:Math.PI/2).setPosition(e[12]+x-origin.x,y-origin.y,z-origin.z);
      if(cut)this.prior.copy(this.current);
      this.fixture.matrixWorldNeedsUpdate=true;
      this.id=p.id;
      this.x=x;
      return this.fixture.visible=true;
    }
    this.id=undefined;
    return this.fixture.visible=false;
  }
  dispose(){
    for(const link of this.links)link.remove();
    this.fixture.removeFromParent();
  }
}
