// The last 2.11 metres of the suspension rotate with the pallet. The pin is at local (0,2.11,0).
import { signs } from './geometry.mjs';
import { beams } from './jibs.mjs';
import { marker } from './marker.mjs';

// The mirror keeps the same materials and instance frames. The distant version packs the
// same details in two draws and uses baked colour instead of microscopic normal mapping.
export function distant(g, mirror=false) {
  const b = mirror?'coarse_timber':'load_timber', f = mirror?'coarse_emitter':'load_emitter';
  const w = mirror?'coarse_webbing':b, metal = mirror?'coarse_steel':b;
  const frame = mirror?0xfff8ec:0xd6b386, web=mirror?0xfaffff:0xdef0f6;
  g.box(b, mirror?0xad9283:0x83502e, [0,-0.718,0], [2.235,0.184,1.712],null,.006);
  g.box(metal,0x4c4c43,[0,-.32,0],[2.227,.045,1.729]);
  for (const sign of signs) {
    const x=sign*.553;
    g.box(b, mirror?0x9f7a61:0x6e482d, [x,0.092,0], [1.089,1.422,1.666]);
    for (let j=0;j<10;j++) {
      const tint = [0xb58e64,0xcda578,0xb08458,0xb69371,0xc1996f][(j+(sign>0?1:0))%5];
      g.box(b,mirror ? (j%3 ? 0xf5e1cf:0xfffbec) : tint,[x,-.553+.1433*j,0],[1.098,.137,1.696]);
    }
    for (const z of signs) {
      for (const y of [-0.565,0.746]) g.box(b, frame, [x,y,z*0.854], [1.1,0.123,0.014]);
      for(const dx of [-.492,.492]) g.box(b,frame,[x+dx,.09,z*.854],[.108,1.19,.014]);
      g.rail(b,frame,[x-sign*z*.399,-.5,z*.854],[x+sign*z*.399,.684,z*.854],.102,.014);
      g.box(w, web, [sign*0.699,-0.002,z*0.865], [0.106,1.59,0.006]);
      g.rod(w,web, [sign*0.699,0.794,z*0.833],[sign*0.049,1.834,z*0.038],0.05,6);
      // Broaden the lower pair in the street and in the wet reflection.
      // Keep their centres, peak radiance and frontmost lens position fixed.
      for (const y of [-0.715,0.746]) marker(g,metal,f,[sign*1.002,y,z*.8701],y<0?.143:.095,y<0?.039:.030,true,sign>0&&y<0);
    }
  }
  if(!mirror) {
    for(const face of signs)g.box(b,0xe3dacf,[-.318,face>0?.477:-.132,face*.85],[.352,.177,.003]);
  }
  g.rod(metal,0x3a3a38,[0,1.805,0],[0,2.13,0],0.099,8);
  g.rod(metal,0xe5a830,[0,1.974,0],[0,2.027,0],0.104,8);
}

export function supports(g) {
  const iron=0x313b43;
  beams(g);
  // Pin, cheek plates and trolley rollers have a fixed size even if the street gets wider.
  const c = 'trolley_steel';
  for (const z of signs) {
    g.box(c,0xc08331,[0,0.107,z*0.12],[0.374,0.22,0.043]);
    g.rod(c,iron,[0,0,z*0.082],[0,0,z*0.145],0.14,14);
    g.rod(c,0xb8ac98,[0,0,z*0.135],[0,0,z*0.167],0.049,8);
    for (const x of [-0.134,0.134]) g.rod(c,iron,[x,0.201,z*0.07],[x,0.201,z*0.162],0.068,10);
  }
  g.rod(c,0x69747c,[0,0,-0.082],[0,0,0.082],0.114,12);
  g.rod('rope_steel',0x414449,[0,0,0],[0,1,0],0.034,10);
}
