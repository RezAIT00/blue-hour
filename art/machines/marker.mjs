// Small weatherproof clearance lamps. The one amber material covers front,
// side and reflected copies. Values in the glass are fractions of the same
// peak radiance. The body and retaining screws take real street reflections.
import { skin, line } from './coach.mjs';
import { signs } from './geometry.mjs';
const sq=x=>x*x;
const clamp=x=>Math.max(0,Math.min(1,x));

// The marker coordinate is the outermost point. The flange, screws and
// optical steps sit behind it, even at the toes of moving decks.
export function marker(g, metal, lamp, [x,y,z], w,h, far, dirty=false) {
  const d=Math.sign(z), small=h<.028, dual=w/h>2.35;
  const depth=Math.min(.0061,.144*h);
  const plate=z-d*depth;
  if(!far){
    const gap=Math.min(h*.39,.014), r=Math.min(.0045,gap*.31);
    g.box(metal,0x241f1c,[x,y,plate-d*.003],[w+gap*2.55,h+gap*.83,.007],null,.003);
    for(const s of signs){
      const u=x+s*(w*.5+gap*.6);
      g.rod(metal,0xb6a991,[u,y,plate],[u,y,plate+d*.0018],r,7,r*.81);
      g.box(metal,0x352e26,[u,y,plate+d*.00196],[r*1.15,r*.34,.0004]);
    }
    // The internal reflector leaks amber into the inside edge of the seal.
    for(const j of signs)skin(g,lamp,0xffffff,[0,1].map(k=>line(6,a=>
      [x+w*(a-.5),y+j*h*(.465+k*.137),plate+d*(.0012-k*.00052)])),d*j<0,
      (p,n,c,[u,v])=>c.setRGB(.022,.006,.0006).multiplyScalar((.4+.6*Math.sin(Math.PI*u))*v));
  } else {
    g.box(metal,0x2e2118,[x,y,plate-d*.003],[w+h*.78,h*1.28,.007]);
  }
  // Straight moulded flutes over two hot points, shallow convex ends and
  // trapped grit along the lower gasket. Keep the light lobes at distance.
  const columns=far?(dual?5:2):small?12:20;
  const heights=far?[-1,0,1]:[-1,-.82,-.43,0,.43,.82,1];
  const rows=heights.map(v=>line(columns,(a,i)=>{
    const u=a*2-1;
    const arc=(1-u*u)*(1-v*v);
    const ridge=!far&&i%2?.214:0;
    return [x+.5*w*u*(1-.4*h/w*v**6),y+h*.5*v,
      plate+d*depth*(.26+.51*Math.sqrt(arc)+ridge)];
  }));
  skin(g,lamp,0xffffff,rows,d<0,(_p,_n,c,[a,b])=>{
    const u=a*2-1,v=b*2-1;
    const u0=dual?Math.abs(u)-.43:u;
    const bulb=Math.exp(-sq(u0/(dual?.178:.33))-sq(v/.408));
    const lobe=Math.exp(-sq(u0/(dual?.46:.788))-sq(v/.773));
    const rib=far?1:Math.round(a*columns)%2?.68:1;
    const scale=(dirty?.82-.57*clamp((u+v+.38)*1.2):1)*rib;
    const rim=(1-u**6)*(1-v**4);
    if(far)c.setRGB(.28+.7*lobe,.087+.68*bulb,.009+.15*bulb);
    else c.setRGB(.034+rim*(.238+.396*lobe+.611*bulb),
      .005+rim*(.041+.225*lobe+.694*bulb),.001+rim*(.019*lobe+.784*bulb));
    c.setRGB(clamp(c.r*scale),clamp(c.g*scale),clamp(c.b*scale));
  });
}

// Stain the surrounding woodwork and paint with the lower part of the
// beam. A short baked falloff, local to the part, follows every pose.
export function spill(g, material, centres, width, height) {
  const rec=g.records.get(material);
  if(!rec)return;
  for(let i=0;i<rec.xyz.length;i+=3){
    const x=rec.xyz[i], y=rec.xyz[i+1], z=rec.xyz[i+2];
    let beam=0;
    for(const [cx,cy,cz] of centres){
      const q=sq((x-cx)/width)+sq((y-cy)/height)+sq((z-cz)/.044);
      if(q<6)beam=Math.max(beam,Math.exp(-q));
    }
    if(!beam)continue;
    const strength=beam*Math.max(0,Math.sign(z)*rec.n[i+2]);
    rec.rgb[i]=clamp(rec.rgb[i]+.51*strength);
    rec.rgb[i+1]=clamp(rec.rgb[i+1]*(1-.31*strength)+.134*strength);
    rec.rgb[i+2]*=1-.68*strength;
  }
}
