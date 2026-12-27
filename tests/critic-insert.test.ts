import { expect, test, vi } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { installInsert } from '../tools/critic/insert.mjs';

test('one low pass with no retiming, no stale shoulder rig, and two cleared histories', () => {
  const lens = new PerspectiveCamera(52,16/9,.1,300);
  const cut = vi.fn();
  const shoulder = vi.fn(() => lens.position.set(4,3,2));
  const rig = { render: shoulder as unknown as (ctx: object, f: {time:number}) => void };
  const engine = { camera:lens, slots:[{key:'camera',module:rig},{key:'light',module:{lab:{image:{cut}}}}] };
  const page = { __bluehour:{engine}, __criticFrame:-1, __criticInsert:-1 };
  const ctx = { camera:lens,interpolated:{position:new Vector3(0,2,-98),distance:98},
    street:{roadHeight:()=>0},pieces:[{block:'canalGrand',startDistance:0}] };
  vi.stubGlobal('window',page);
  try {
    installInsert({ first:354,back:465,
      spec:{ name:'skimG1',space:'road',time:6.07,position:[-3.55,.49,-2.95],target:[.15,.9,-.78],focalLengthMm:32 } });
    for(let i=353;i<=465;i++){
      page.__criticFrame=i;
      rig.render(ctx,{time:(i+.5)/60});
      if(i===353 || i===465) expect(lens.position.toArray()).toEqual([4,3,2]);
      else {
        expect(page.__criticInsert).toBe(i);
        expect(lens.position.y).toBe(.49);
        if(i>393) expect(lens.position.z).toBeCloseTo(-98.6781-9.32*.11+2.95,5);
      }
    }
    expect(shoulder).toHaveBeenCalledTimes(113);
    expect(cut).toHaveBeenCalledTimes(2);
  } finally { vi.unstubAllGlobals(); }
});

test('the parcel lens follows the actual game mesh through the throw and rests on the sill', () => {
  const camera = new PerspectiveCamera(52,16/9,.1,300);
  const cut = vi.fn();
  const mesh = { visible:false, position:new Vector3(3.4,6.7,-175) };
  const joint = vi.fn((name:string,v:Vector3)=>v.set(.51,6,-170));
  const rig = { render: (_ctx:object,_f:object)=>camera.position.set(0,1,2) };
  const engine = { camera, slots:[
    {key:'camera',module:rig}, {key:'light',module:{lab:{image:{cut}}}},
    {key:'game',ctx:{world:{ getObjectByName:(n:string)=>n==='parcel in the air'?mesh:null }}}
  ] };
  const page={ __bluehour:{engine},__criticFrame:100,__parcelPictures:0 };
  const tray={id:31,hatch:{x:7.62,y:7,height:1.4},at:183,state:'open'};
  const ctx={camera,interpolated:{position:new Vector3(0,5,-175),distance:175},pieces:[{deliveries:[tray]}],
    street:{roadHeight:()=>0},courierVisual:{joint}};
  vi.stubGlobal('window',page);
  try{
    installInsert({first:100,back:170,spec:{name:'parcel',focalLengthMm:35,delivery:31}});
    rig.render(ctx,{});
    expect(joint).toHaveBeenCalledOnce();
    mesh.visible=true;
    for(let i=101;i<151;i++){
      page.__criticFrame=i;
      mesh.position.set(.51+(i-101)*.135,6.65,-170-(i-101)*.26);
      rig.render(ctx,{});
      const projected=mesh.position.clone().project(camera);
      expect(Math.abs(projected.x)).toBeLessThan(.01);
      expect(Math.abs(projected.y)).toBeLessThan(.1);
      expect(Math.abs(projected.z)).toBeLessThan(1);
    }
    expect(page.__parcelPictures).toBe(50);
    mesh.visible=false;
    tray.state='done';
    page.__criticFrame=151;
    rig.render(ctx,{});
    expect(joint).toHaveBeenCalledOnce();
    expect(new Vector3(7.33,6.445,-183).project(camera).x).toBeCloseTo(0,4);
    page.__criticFrame=170;
    rig.render(ctx,{});
    expect(camera.position.toArray()).toEqual([0,1,2]);
    expect(cut).toHaveBeenCalledTimes(2);
  }finally{vi.unstubAllGlobals()}
});
