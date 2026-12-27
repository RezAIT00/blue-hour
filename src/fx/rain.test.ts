import { Group, InstancedBufferGeometry, Matrix4, Mesh, PerspectiveCamera, Texture, Vector3, Vector4 } from 'three';
import { expect, it } from 'vitest';
import type { GameContext, LedgeSpot } from '../contracts';
import { Air } from './air';
import { landing, laundryPieces } from './line';
import { gutters } from './gutter';
import { createSpray } from './spray';
import { lampRain } from './rain';
import { Drainage, outlets, survey } from './drainage';

it('shares one batch between splash, rainfall and wet lens with all quality changes', () => {
  const light = { rain: 0 }, world = new Group(), forced = { empty: false };
  const ctx = { light, world, pieces: [], courierVisual: { joint() {} }, camera:new PerspectiveCamera(), originOffset:new Vector3(),
    quality:'high', forced } as unknown as GameContext;
  const air = new Air(), tex = new Texture(), spray = createSpray(ctx, air, tex);
  const beads = world.getObjectByName('fx.beads') as Mesh<InstancedBufferGeometry>;
  const geometry = beads.geometry, material = beads.material;
  let time = 0;
  const draw = () => {
    time += 1/60;
    spray.render(time);
    expect(beads.geometry).toBe(geometry);
    expect(beads.material).toBe(material);
    expect(beads.visible).toBe(geometry.instanceCount > 0);
    expect(world.children).toHaveLength(3);
    return geometry.instanceCount;
  };
  expect(draw()).toBe(0);
  let previous = 0;
  for (const tier of ['low', 'medium', 'high', 'ultra'] as const) {
    spray.setQuality(tier);
    light.rain = 1;
    const shower = draw();
    expect(shower).toBeGreaterThan(previous);
    previous = shower;
    air.trail.until = 10;
    const both = draw();
    expect(both).toBeGreaterThan(shower);
    light.rain = 0;
    expect(draw()).toBe(both-shower);
    light.rain = 1;
    forced.empty = true;
    expect(draw()).toBe(0);
    forced.empty = false;
    air.reset();
    expect(draw()).toBe(shower);
  }
  spray.dispose();
  tex.dispose();
  expect(world.children).toHaveLength(0);
});

it('keeps illuminated rain over the real street lamps across an origin shift', () => {
  const camera = new PerspectiveCamera(), entry = new Matrix4().makeTranslation(0, 0.2, 11);
  const lights = [
    { kind: 'shop', side: 'left', at: 11, x: -7, y: 2.6 },
    { kind: 'lamp', side: 'left', at: 8, x: -4, y: 6.2 },
    { kind: 'lamp', side: 'left', at: 24, x: -4, y: 5.4 },
    { kind: 'lamp', side: 'right', at: 21, x: 4, y: 6.7 },
  ];
  const ctx = {
    layout: { blocks: { canalGrand: { lights } } }, camera, pieces: [{block:'canalGrand', entry, length:170}],
  } as unknown as GameContext;
  const lamps = lampRain(ctx);
  lamps.update();
  expect(lamps.left.value.toArray()).toEqual([-4,6.4,3,3]);
  expect(lamps.right.value.toArray()).toEqual([4,6.9,-10,10]);
  entry.makeTranslation(0, 0.2, 111);
  camera.position.z += 100;
  lamps.update();
  expect(lamps.left.value.toArray()).toEqual([-4,6.4,103,3]);
  expect(lamps.right.value.toArray()).toEqual([4,6.9,90,10]);
  camera.position.z = 95; // halfway between positions 103 and 87
  lamps.update();
  expect(lamps.left.value.w).toBe(16);
  camera.position.z = 94.8;
  lamps.update();
  expect(lamps.left.value.w).toBeGreaterThan(14);
  expect(lamps.left.value.z).toBe(87);
  camera.position.z = 84;
  lamps.update();
  expect(lamps.left.value.toArray()).toEqual([-4,5.4 + 0.2,87,3]);
  // Look ahead from a little over six metres. The near lamp is
  // behind the camera. The fan belongs to the one in front.
  camera.position.set(0, 6.2, 101);
  camera.updateMatrixWorld();
  lamps.update();
  expect(lamps.left.value.z).toBe(87);
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld();
  lamps.update();
  expect(lamps.left.value.z).toBe(103);
  camera.position.z = -20;
  lamps.update();
  expect(lamps.left.value.w).toBe(20);
  expect(lamps.right.value.w).toBe(20);
});

it('drains the three kinds of ledge on the simulation clock and starts clean each run', () => {
  const water = new Drainage();
  water.step(0.8);
  for (let i = 1; i <= 40 * 120; i++) {
    water.step(0);
    if (i === 10 * 120) {
      expect(water.since).toBe(10);
      expect(water.peak).toBe(0.8);
      expect(water.at('landing')).toBeCloseTo(0.8 * 11 / 21, 8);
    }
    if (i === 21 * 120) {
      expect(water.at('landing')).toBe(0);
      expect(water.at('awning')).toBeGreaterThan(0);
    }
    if (i === 29 * 120) {
      expect(water.at('awning')).toBe(0);
      expect(water.left).toBeGreaterThan(0);
    }
    if (i === 39 * 120) expect(water.left).toBe(0);
  }
  water.step(0.6);
  expect(water.peak).toBe(0.6);
  expect(water.since).toBe(0);
  water.step(0.2);
  expect(water.left).toBeGreaterThan(0.59);
  expect(water.rain).toBe(0.2);
  water.reset();
  expect(water.left + water.peak + water.rain + water.since).toBe(0);
});

it('keeps ledges wet through the gradual taper of the night shower', () => {
  const water = new Drainage();
  water.step(1);
  const steps = 120 * 16;
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    const rain = 1 - f * f * (3 - 2 * f);
    water.step(rain);
    expect(water.left).toBeGreaterThanOrEqual(rain);
  }
  expect(water.since).toBeCloseTo(1 / 120);
  expect(water.left).toBeGreaterThan(0.5);
  expect(water.left).toBeLessThan(0.8);
  for (let i = 1; i < 120 * 20; i++) water.step(0);
  expect(water.at('landing')).toBeGreaterThan(0);
  for (let i = 0; i < 120; i++) water.step(0);
  expect(water.at('landing')).toBe(0);
  const left = water.left;
  water.step(0.04);
  expect(water.left).toBeCloseTo(left, 3);
  expect(water.since).toBe(0);
});

it('spends instances only on draining edges near the view, across a shift and a quality change', () => {
  const camera = new PerspectiveCamera(), entry = new Matrix4().makeTranslation(0, 0, 11);
  const lip = { side:'left', x:-7.62, y:5, width:3.1, out:1.05 };
  const ledges = [
    { ...lip,kind:'awning', at:8 },
    { ...lip,kind:'landing', at:9 },
    { ...lip,kind:'cornice', at:11 },
    { ...lip,kind:'awning', at:51 },
  ];
  const ctx = {
    camera, layout:{blocks:{canalGrand:{ledges},broomeSpring:{}}},
    pieces:[{block:'canalGrand',entry,length:150}],
  } as unknown as GameContext;
  const air = new Air(), roof = outlets(ctx,air);
  expect(roof.update(144,'high')).toBe(0);
  expect(roof.start.value).toBe(144);
  air.drains.step(1);
  const high = roof.update(144,'high');
  expect(high).toBeGreaterThan(0);
  expect(roof.update(80,'low')).toBeLessThan(high);
  entry.makeTranslation(0,0,411);
  camera.position.z+=400;
  expect(roof.update(144,'high')).toBe(high);
  for (let i=0;i<22*120;i++) air.drains.step(0);
  expect(roof.update(144,'high')).toBe(2*high/3);
  for (let i=0;i<10*120;i++) air.drains.step(0);
  expect(roof.update(144,'high')).toBe(high/3);
  air.reset();
  expect(roof.update(144,'high')).toBe(0);
});

it('splits water from a long cornice over the next stair and awning', () => {
  const lip: LedgeSpot = { kind: 'cornice', x: -7.62, y: 24, side:'left', at: 74, width: 14, out: 0.72 };
  const stair: LedgeSpot = { ...lip, kind:'landing', y: 19, at: 75, width: 6, out: 1.05 };
  const cloth: LedgeSpot = { ...lip, kind:'awning', y: 4, at: 71, width: 5, out: 1.22 };
  const receivers: Vector4[] = [];
  const edges = survey([lip, stair, { ...stair, y: 14 }, cloth,
    { ...cloth, at: 78, out: 0.3 }, { ...stair, x: 7.62, side:'right' }], receivers);
  expect(edges[0]!.x).toBeCloseTo(-6.886);
  expect(receivers[0]!.toArray()).toEqual([-1,3,5,0]);
  expect(receivers[1]!.toArray()).toEqual([3,2.5,20,0]);
  expect(receivers[2]!.y).toBeLessThan(0);
  expect(receivers[3]!.toArray()).toEqual([0,3,5,0]);
  expect(receivers.length).toBe(edges.length*3);
});

it('ties a line to the two ends of the lowest landing and omits it on a bare wall', () => {
  const iron: LedgeSpot={kind:'landing',side:'left',at:73.81,x:-7.62,y:5.69,width:6.57,out:1.05};
  const edges:LedgeSpot[]=[{...iron,kind:'awning',at:72},{...iron,at:72.2,y:9.5},
    {...iron,at:71.96,width:1.2},{...iron,at:117.2},iron];
  expect(landing(edges,'left').sub(new Vector4(-6.57,6.67,73.81,3.218)).length()).toBeLessThan(1e-6);
  expect(landing(edges,'right').w).toBe(0);
  expect(landing(undefined,'left').w).toBe(0);
});

it('keeps cloth, slip contacts, leaves and drainage in one material through a change of quality', () => {
  const world = new Group(), camera = new PerspectiveCamera();
  const entry = new Matrix4().makeTranslation(0,0,73.81);
  const light = { rain:0 }, forced = { empty:false };
  const iron = { kind:'landing', side:'left', at:73.81, x:-7.62, y:5.69, width:6.57, out:1.05 };
  const block = { hatches:[{x:-7,y:1,height:1,at:74,side:'left'}], anchors:[], kerb:{left:-4.2,right:4.2}, ledges:[iron] };
  const ctx = {
    light, world, forced, camera, originOffset:new Vector3(), interpolated:{distance:72.9}, quality:'high',
    layout:{blocks:{canalGrand:block,broomeSpring:block}},
    pieces:[{block:'canalGrand',entry,length:150,startDistance:0}],
  } as unknown as GameContext;
  const air = new Air(), tex = new Texture(), stage = gutters(ctx,air,tex);
  const batch = world.getObjectByName('fx.gutter') as Mesh<InstancedBufferGeometry>;
  const geometry = batch.geometry, material = batch.material;
  for (const [q,levels,streams] of [['low',2,2],['medium',3,3],['high',4,5],['ultra',5,7]] as const) {
    stage.setQuality(q);
    air.reset();
    light.rain = 0;
    stage.render();
    const dry = laundryPieces+2*(levels+1);
    expect(geometry.instanceCount).toBe(dry);
    air.drains.step(1);
    light.rain = 1;
    stage.render();
    expect(geometry.instanceCount).toBe(dry+streams+144);
    expect(batch.geometry).toBe(geometry);
    expect(batch.material).toBe(material);
    expect(batch.visible).toBe(true);
    expect(world.children).toHaveLength(1);
  }
  forced.empty = true;
  stage.render();
  expect(batch.visible).toBe(false);
  stage.dispose();
  tex.dispose();
  expect(world.children).toHaveLength(0);
});
