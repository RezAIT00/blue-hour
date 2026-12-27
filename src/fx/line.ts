import { Vector4 } from 'three';
import type { Node } from 'three/webgpu';
import {
  cos, float, If, instanceIndex, mix, normalize, positionGeometry, renderGroup,
  select, sin, smoothstep, uniformArray, vec3, vec4,
} from 'three/tsl';
import type { Air } from './air';
import type { GameContext, LedgeSpot, Side, StreetPiece } from '../contracts';

type V3 = Node<'vec3'>;
const sections = 8, rows = 3;
const panels = sections * rows;
const perLine = panels + sections + 2;
export const laundryPieces = 2 * perLine;

/** Tie to both ends of an actual escape on the low storey. The top
 * bar is 92 cm above the floor, 6 cm above the drip edge in layout. */
export function landing(ledges: readonly LedgeSpot[] | undefined, side: Side) {
  let best: LedgeSpot | undefined;
  for (const ledge of ledges ?? []) {
    if (ledge.kind !== 'landing' || ledge.side !== side || ledge.width < 2.5 || ledge.y > 6) continue;
    if (!best || Math.abs(ledge.at - 72) < Math.abs(best.at - 72)) best = ledge;
  }
  if (!best) return new Vector4(0,0,0,0);
  return new Vector4(best.x - Math.sign(best.x)*best.out, best.y+0.98, best.at, best.width/2-0.067);
}

/** Two short lines across the fronts of the railings. A single piece
 * of striped linen per block, held at the corners by two wooden pegs.
 * Each tile uses the same 2 by 3 divisions as a leaf or a drop. */
export function laundry(ctx: GameContext, air: Air, rain: Node<'float'>) {
  const kit = ctx.light.kit;
  const rails = {
    canalGrand: landing(ctx.layout.blocks.canalGrand.ledges,'left'),
    broomeSpring: landing(ctx.layout.blocks.broomeSpring.ledges,'right'),
  };
  const slots = [new Vector4(),new Vector4()];
  const bars = uniformArray<'vec4'>(slots,'vec4').setGroup(renderGroup);
  function place(index:number,piece:StreetPiece) {
    if (!piece.block) return;
    const o=piece.entry.elements, bar=rails[piece.block];
    const z=o[14]!-bar.z;
    const width=Math.abs(z-ctx.camera.position.z)<41?bar.w:0;
    slots[index]!.set(o[12]!+bar.x,o[13]!+bar.y,z,width);
  }
  function sample() {
    const point=vec3(0).toVar(), data=vec4(0).toVar(), tint=vec4(0).toVar();
    const id=instanceIndex.toFloat(), bar=bars.element(id.div(perLine).floor().toInt());
    If(bar.w.greaterThan(0.001),()=>{
      const k=id.mod(perLine), uv=positionGeometry.xy;
      const line=k.greaterThanEqual(panels).and(k.lessThan(panels+sections));
      const peg=k.greaterThanEqual(panels+sections);
      const u=k.mod(sections).add(uv.x.mul(0.5).add(0.5)).div(sections);
      const v=k.div(sections).floor().add(uv.y.oneMinus().mul(0.5)).div(rows);
      const side=bar.x.sign(), t=air.water.x;
      const width=side.mul(0.052).add(0.384);
      const span=u.mul(2).sub(1), centre=bar.w.mul(0.27);
      const tip=k.mod(2).mul(2).sub(1);
      const z=select(line,span.mul(bar.w),centre.add(select(peg,
        tip.mul(width).mul(0.93).add(uv.x.mul(0.0084)),span.mul(width))));
      const sag=z.div(bar.w.max(0.01)).pow2().oneMinus();
      const tie=vec3(bar.x.sub(side.mul(sag.mul(0.038))),bar.y.sub(sag.mul(0.155)),bar.z.add(z));
      // The gust reaches the iron after the engine passes. The free
      // edge responds last. A soaked cloth has a smaller excursion.
      const wind=air.velocity(tie) as V3;
      const lag=v.mul(0.15).add(0.12);
      const gust=air.passing(tie,lag);
      const wet=rain.mul(-0.27).add(1);
      const pull=gust.mul(0.54).add(wind.z.mul(0.11)).mul(wet).clamp(-0.16,0.88);
      const flutter=t.mul(9.57).sub(v.mul(5.34)).add(u.mul(3.33)).add(bar.x);
      const curl=sin(flutter).mul(pull).mul(0.23);
      const depth=u.mul(16.38).add(v.mul(1.32)).add(curl.mul(4.3)).add(0.7);
      const fold=sin(depth).mul(0.029).add(sin(depth.mul(1.91)).mul(0.009));
      const ripple=sin(u.mul(3.14)).mul(0.026);
      const out=fold.add(curl).add(0.066).add(pull.mul(0.38)).mul(v).add(0.009);
      const down=v.mul(0.784).mul(pull.pow2().mul(-0.46).add(1)).add(ripple);
      const cloth=vec3(out.mul(side.negate()),down.negate(),pull.add(curl).mul(v.pow2()).mul(0.47));
      const cord=vec3(side.mul(-0.002),uv.y.mul(0.0031),0);
      const pin=vec3(side.mul(-0.024),uv.y.mul(0.044),uv.y.mul(tip).mul(0.009));
      point.assign(tie.add(select(line,cord,select(peg,pin,cloth))));
      const crease=cos(depth).mul(0.66).add(cos(depth.mul(1.91)).mul(0.35)).mul(v);
      const n=normalize(vec3(side.negate(),curl.add(0.21),crease));
      const lamp=kit?(kit.irradiance(point,n) as V3).mul(0.34):vec3(0.26);
      const sky=kit?(kit.sky(vec3(0,1,0)) as V3).mul(0.11):vec3(0.17);
      const cotton=vec3(0.79,0.795,0.706).mul(sin(depth).mul(0.15).add(0.83));
      const material=select(line,vec3(0.369,0.246,0.132),select(peg,vec3(0.58,0.302,0.105),cotton));
      tint.assign(vec4(lamp.add(sky).mul(material),1));
      data.assign(vec4(u,v,5,select(line.or(peg),float(0),side)));
    });
    return {point,data,tint};
  }
  return {place,sample,clear(){slots[1]!.w=0;}};
}

export function linenColour(data: Node<'vec4'>, dye: Node<'vec4'>) {
  const x=data.x.sub(0.5).abs(),y=data.y;
  const stripe=smoothstep(0.009,0.015,x.sub(0.371).abs()).oneMinus()
    .add(smoothstep(0.003,0.008,x.sub(0.406).abs()).oneMinus());
  const selvedge=smoothstep(0.478,0.485,x).max(smoothstep(0.967,0.976,y));
  const colour=select(data.w.greaterThan(0),vec3(0.19,0.31,0.39),vec3(0.58,0.145,0.091));
  const seam=selvedge.mul(-0.19).add(1);
  const weave=sin(data.x.mul(249.2)).mul(sin(data.y.mul(205.8))).mul(0.033).add(1);
  const wet=mix(vec3(1),colour,stripe).mul(seam).mul(weave);
  return vec4(select(data.w.equal(0),dye.rgb,dye.rgb.mul(wet)),dye.w);
}
