import { Group, InstancedBufferGeometry, Mesh, Object3D, Texture, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { GameContext, Side } from '../contracts';
import { Pulse, compression, emission, plumeLength } from './pulse';
import { createJets } from './jets';
import { createHaze } from './haze';
import { vec3 } from 'three/tsl';
import type { LightKit } from '../contracts';

it('keeps the two lights inside the moving exhaust, tracking spool through shutdown', () => {
  const world = new Group(), noise = new Texture();
  const lamps: { source: Object3D, candela: number, cone:number, color:readonly number[], remove():void }[] = [];
  const courier = { thrust: 1, spool: 1, burning:true }, forced = { empty:false };
  const axes = { left:new Vector3(-0.28,-1,0.6).normalize(), right:new Vector3(0.25,-1,0.37).normalize() };
  const nozzle = (side:Side, position:Vector3, direction:Vector3) => {
    position.set(side==='left'?-0.27:0.27, 2.1, -15.7);
    direction.copy(axes[side]);
  };
  const kit = {
    lateLayer:7,
    addLamp(source:Object3D, options:{candela:number,cone:number,color:readonly number[]}) {
      const lamp = { source,...options,remove(){lamps.splice(lamps.indexOf(lamp),1);} };
      lamps.push(lamp);
      return lamp;
    },
  };
  const light = { kit, exposure:1.65, night:0 };
  const ctx = { courier, courierVisual:{nozzle}, forced, light, world } as unknown as GameContext;
  const jets = createJets(ctx,noise,new Pulse());
  jets.render(0);
  expect(lamps).toHaveLength(2);
  for (const [i,side] of (['left','right'] as const).entries()) {
    const lamp=lamps[i]!, source=lamp.source;
    const exit=new Vector3(), direction=new Vector3();
    nozzle(side,exit,direction);
    const d=source.getWorldPosition(new Vector3()).sub(exit);
    expect(d.length()).toBeGreaterThan(0.09);
    expect(d.length()).toBeLessThan(0.19);
    expect(d.normalize().dot(direction)).toBeCloseTo(1,6);
    expect(source.getWorldDirection(new Vector3()).dot(direction)).toBeCloseTo(-1,6);
    expect(lamp.cone).toBeGreaterThan(Math.PI/2);
    expect(lamp.cone).toBeLessThan(Math.PI*0.7);
  }
  const on = lamps[0]!.candela;
  expect(on).toBeGreaterThan(0);
  // The night camera scales blue up and red down under the sodium
  // lamps. Check the illuminated neutral surface in that balance.
  const saturation = (rgb:readonly number[]) => {
    const white=[0.62,1.04,2.17];
    const channels=rgb.map((v,i)=>v*white[i]!);
    return 1-Math.min(...channels)/Math.max(...channels);
  };
  const old=saturation([0.62,0.8,1]);
  // Keep some blue on a neutral witness, but below half the old
  // linear saturation. The actual cloth sample is measured in sRGB.
  for (const lamp of lamps) {
    expect(saturation(lamp.color)).toBeGreaterThan(0.19);
    expect(saturation(lamp.color)).toBeLessThan(old*0.5);
  }
  for (const [night,exposure] of [[0,1.65],[0.3,1.73],[1,1.95],[2,2.2]] as const) {
    light.night=night;
    light.exposure=exposure;
    jets.render(0);
    for(const lamp of lamps) expect(lamp.candela*exposure).toBeCloseTo(on*1.65,6);
  }
  light.exposure=1.65;
  courier.thrust=0.3;
  courier.spool=0.41;
  jets.render(0);
  expect(lamps[0]!.candela).toBeLessThan(on*0.31);
  expect(lamps[0]!.candela).toBeGreaterThan(on*0.24);
  courier.thrust=0;
  jets.render(0.1);
  expect(lamps.some(l=>l.candela>0)).toBe(false);
  forced.empty=true;
  courier.thrust=1;
  jets.render(0.2);
  expect(lamps.some(l=>l.candela>0)).toBe(false);
  jets.dispose();
  noise.dispose();
  expect(lamps).toHaveLength(0);
  expect(world.children).toHaveLength(0);
});

it('adds three hot wet surfaces inside the existing haze batch and removes them as rain stops', () => {
  const noise = new Texture(), kit = {
    scatter:() => vec3(1), irradiance:() => vec3(1), behindLate:() => vec3(0),
  } as unknown as LightKit;
  const light = {rain:0}, courier = {thrust:1,spool:1,speed:13,burning:true,altitude:1};
  const ctx = { courier, forced:{empty:false}, light } as unknown as GameContext;
  const sources = [{mesh:new Object3D()},{mesh:new Object3D()}];
  sources[0]!.mesh.position.x = -0.24;
  sources[1]!.mesh.position.x = 0.24;
  const haze = createHaze(noise,7,kit.behindLate,kit);
  const mesh = haze.meshes[0] as Mesh<InstancedBufferGeometry>;
  const initial = mesh.geometry;
  const take = (wet:number) => {
    light.rain = wet;
    haze.align(ctx,2,sources);
    expect(haze.meshes).toHaveLength(1);
    expect(mesh.geometry).toBe(initial);
    return mesh.geometry.instanceCount;
  };
  expect(take(0)).toBe(2);
  expect(take(1)).toBe(5);
  expect(take(0.02)).toBe(2);
  courier.thrust = 0;
  courier.spool = 0.35;
  take(1);
  expect(mesh.visible).toBe(false);
  haze.dispose();
  noise.dispose();
});

it('shows standing cells at the pressures of a short climb and a sustained burn', () => {
  // On the Broome pass the first picture after a re-press can have
  // lower pressure than either adjacent picture. It still has cells.
  expect(compression(0.08)).toBe(0);
  expect(compression(0.50)).toBeGreaterThan(0.25);
  expect(compression(0.7484)).toBeGreaterThan(0.9);
  expect(compression(0.9088)).toBe(1);
  for (let p=0;p<1;p+=0.01) {
    const next = compression(p+0.01);
    expect(next).toBeGreaterThanOrEqual(compression(p));
    expect(next-compression(p)).toBeLessThan(0.04);
  }
});

it('strikes at the first tick, cuts out with pressure and cools independently', () => {
  const pulse = new Pulse(), dt = 1 / 120;
  pulse.step(true,0.08,dt);
  expect(plumeLength(0.08)).toBeCloseTo(0.5,2);
  expect(plumeLength(1)).toBeGreaterThan(1.2);
  expect(emission(true,0.08)).toBeGreaterThan(0.5);
  expect(pulse.ignition).toBe(1);
  expect(pulse.puff).toBe(0);
  for(let i=0;i<240;i++) pulse.step(true,1,dt);
  expect(pulse.heat).toBeGreaterThan(0.95);
  expect(pulse.ignition).toBe(0);
  for(let i=0;i<12;i++) pulse.step(false,Math.exp(-dt*(i+1)/0.085),dt);
  expect(emission(false,0.4)).toBe(0);
  expect(emission(false,0.41)).toBeGreaterThan(0);
  expect(pulse.puff).toBeGreaterThan(0.6);
  for(let i=0;i<16;i++) pulse.step(false,0,dt);
  expect(pulse.puff).toBe(0);
  expect(pulse.heat).toBeGreaterThan(0.64);
  for(let i=0;i<270;i++) pulse.step(false,0,dt);
  expect(pulse.heat).toBeLessThan(0.05);
  pulse.reset();
  expect([pulse.heat,pulse.puff,pulse.ignition]).toEqual([0,0,0]);
});
