// Check where the new plume passes the real boot, shin and thigh
// capsules. No browser, images or changes to the rig. --tilt compares
// a proposed outward offset to the direction at the current mouth.
// --joint instead tries a permanent angle in radians around pack Z.
// node art/fx/axes.mjs --as S4,O4 --joint 0.12,0.14,0.16
import path from 'node:path';
import fs from 'node:fs';
import { build } from 'vite';
import { Line3, Ray, Vector3 } from 'three';
import { openView } from '../../tools/lib/view.mjs';
import { parseArgs, list } from '../../tools/lib/args.mjs';
import { open } from '../../src/game/tools/bundle.mjs';

const args = parseArgs(process.argv.slice(2)), root = process.cwd();
if (args.base) process.env.BLUEHOUR_MAIN = args.base;
const overlay = args.as ?? 'S4', view = await openView(root, overlay, 'check');
const target = path.resolve(root,'out/S4/axes'), base = view.dir.replaceAll('\\','/');
fs.mkdirSync(target,{recursive:true});
const folder = {street:'world/street',courier:'courier',objects:'world/objects',machines:'world/machines',fx:'fx'};
const entry = [
  'export * from "' + base + '/src/game/tools/entry.mjs";',
  'export { emission, plumeLength } from "' + base + '/src/fx/pulse.ts";',
  ...Object.entries(folder).map(([k,v])=>'import { create as '+k+' } from "'+base+'/src/'+v+'/index.ts";'),
  'export const real = { '+Object.keys(folder)+' };',
];
const from = path.join(target,'head.mjs');
fs.writeFileSync(from,entry.join('\n'));
await build({root:view.dir,configFile:path.join(view.dir,'vite.config.mjs'),logLevel:'silent',publicDir:false,ssr:{noExternal:true},
  build:{ssr:from,outDir:target,emptyOutDir:false,copyPublicDir:false,minify:false,target:'node22',
    rolldownOptions:{output:{entryFileNames:'body.mjs',codeSplitting:false}}}});
const m = await import('../../out/S4/axes/body.mjs');
process.chdir(view.dir);
const house = await open(m), {courier:c,courierVisual:cv} = house.ctx;
const ray = new Ray(), axis = new Vector3(), point = new Vector3(), limb = new Vector3(), line = new Line3();
const seeds = list(args.seeds ?? '1,2,3,4,12').map(Number), seconds = Number(args.seconds ?? 30);
if (args.joint && args.tilt) throw Error('Choose one trial, --joint or --tilt');
const tilts = [0,...list(args.joint ?? args.tilt).map(Number)]
  .map(cant=>({cant,within40mm:0,inside:0,above80:0,min:1,worst:null}));
// Reconstruct pack Z without copying or modifying a pose in the rig.
// In that frame the two ball joints define X. The arm from chest
// to their midpoint is v.y Y + v.z Z, hence Z is parallel to
// v.y (X cross arm) + v.z arm. See JOINTS.chest and MOUTH in courier.
const depth = 0.132, pivot = new Vector3(), chest = new Vector3();
const l = new Vector3(), r = new Vector3(), arm = new Vector3(), x = new Vector3(), z = new Vector3();
const rig = JSON.parse(fs.readFileSync('src/courier/rig.json')).bones;
const mount = name => new Vector3().fromArray(rig.find(b => b.name===name).offset);
const v = mount('pack').add(mount('nozzleL').lerp(mount('nozzleR'),0.5)).sub(new Vector3(0,0.08,0));
let live = 0;
for (const seed of seeds) {
  house.start(seed);
  for (let tick=1; tick<=120*seconds && house.ctx.run.phase!=='over'; tick++) {
    house.step(house.bot(1));
    if (!m.emission(c.burning,c.thrust)) continue;
    if (args.joint) {
      cv.nozzle('left',l,axis);
      l.addScaledVector(axis,-depth);
      cv.nozzle('right',r,axis);
      r.addScaledVector(axis,-depth);
      cv.joint('chest',chest);
      arm.lerpVectors(l,r,0.5).sub(chest);
      x.subVectors(r,l).normalize();
      z.crossVectors(x,arm).multiplyScalar(v.y).addScaledVector(arm,v.z).normalize();
    }
    for (const side of ['left','right']) {
      cv.nozzle(side,ray.origin,axis);
      pivot.copy(ray.origin).addScaledVector(axis,-depth);
      const reach = m.plumeLength(c.thrust);
      live++;
      for (const row of tilts) {
        ray.direction.copy(axis);
        const away = (side==='left'?-1:1)*row.cant;
        if (args.joint) {
          ray.direction.applyAxisAngle(z,away);
          ray.origin.copy(pivot).addScaledVector(ray.direction,depth);
        } else {
          ray.direction.x += away;
          ray.direction.normalize();
        }
        let near=1;
        for (const cap of cv.body) {
          if (!/^(thigh|foot|shin)/.test(cap.part)) continue;
          ray.distanceSqToSegment(cap.a,cap.b,point,limb);
          if (point.distanceToSquared(ray.origin)>reach*reach) {
            ray.at(reach,point);
            line.set(cap.a,cap.b).closestPointToPoint(point,true,limb);
          }
          const gap = point.distanceTo(limb)-cap.radius;
          near = Math.min(near,gap);
          if (gap<row.min) {
            row.min=gap;
            row.worst={seed,tick,side,part:cap.part,along:point.distanceTo(ray.origin),thrust:c.thrust};
          }
        }
        if (near<0.04) row.within40mm++;
        if (near<0) {
          row.inside++;
          if (c.thrust>0.8) row.above80++;
        }
      }
    }
  }
}
const result = {main:view.head,overlay,seeds,seconds,live,trial:args.joint?'joint':'tilt',tilts};
fs.writeFileSync(path.join(target,args.out??'last.json'),JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
