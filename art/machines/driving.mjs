import {CircleGeometry, PlaneGeometry} from 'three';
import {orient, signs, X, Y} from './geometry.mjs';
import {wheels} from './wheels.mjs';
import {line, skin} from './coach.mjs';

// At the closest pass the driver is still over 15 m down the street.
// Give this saloon a deep bronze finish, a single painted body and a pair
// of sealed beams each side. Its glazing uses the original bowed panes.
export function driving(g,runningGear) {
  const metal={xyz:[],n:[],uv:[],rgb:[],index:[]};
  for(const [name,r] of g.records) {
    if(!name.startsWith('coarse_')||name==='coarse_emitter')continue;
    if(name==='coarse_glass') {
      g.records.set('crossing_glass',r);
      continue;
    }
    if(name==='coarse_carPaint'){
      // Share the same wet enamel and beaded rain as the stationary cars.
      const tint=[.321,.192,.087];
      g.records.set('crossing_carPaint',{...r,rgb:r.rgb.map((c,i)=>c*tint[i%3])});
      continue;
    }
    const start=metal.xyz.length/3;
    metal.xyz.push(...r.xyz);
    metal.n.push(...r.n);
    metal.uv.push(...r.uv);
    metal.rgb.push(...r.rgb);
    metal.index.push(...r.index.map(i=>i+start));
  }
  g.records.set('crossing_steel',metal);
  wheels(g,{...runningGear,rolling:true},'crossing_steel','crossing_steel',true);
  // Seen side-on across the wet road, the front panes frame a driver
  // between the head restraint and the wheel. Keep that shadow connected
  // even when a bright window passes behind the car.
  const driver='crossing_steel';
  const section=(y,z,rx,rz)=>line(7,t=>{
    const a=2*Math.PI*t;
    return [-.407+rx*Math.sin(a),y,z+rz*Math.cos(a)];
  });
  skin(g,driver,0x263038,[section(.831,-.243,.206,.148),
    section(1.019,-.21,.236,.12),section(1.094,-.235,.081,.09)]);
  skin(g,driver,0x6c4a39,[section(1.044,-.242,.057,.06),
    section(1.108,-.273,.073,.106),section(1.202,-.272,.093,.123)]);
  skin(g,driver,0x261f1c,[section(1.189,-.269,.097,.124),
    section(1.285,-.254,.082,.097),section(1.326,-.25,.002,.003)]);
  for(const s of signs){
    const elbow=[-.407+.204*s,.924,-.373];
    g.rod(driver,0x23292d,[-.407+.171*s,1.021,-.214],elbow,.076,4,.059,true);
    g.rod(driver,0x2a3438,elbow,[-.407+.143*s,1.012,-.558],.059,4,.041,true);
  }
  g.ring(driver,0x161918,[-.408,.916,-.532],.172,.019,orient(X,-.502),8,3);
  // The backs of the lenses are inside the body. Keep the reflectors,
  // spend the hidden triangles on the outboard wheel faces instead.
  const light='crossing_emitter';
  for(const s of signs) {
    const nose=orient(Y,-s*.06),tail=orient(Y,s*.06);
    for(const sign of signs) {
      const x=s*(.582+sign*.089),z=-2.412+sign*.00534;
      g.box(light,0xb69162,[x,.632,z],[.169,.136,.009],nose);
      g.add(light,new CircleGeometry(.052,9),0xfff4da,[x,.632,z-.014],orient(Y,Math.PI-s*.06));
    }
    g.add(light,new PlaneGeometry(.243,.069),0xc22617,[.626*s,.753,2.417],tail);
    g.add(light,new PlaneGeometry(.116,.043),0xb3361c,[.893*s,.735,2.296],orient(Y,s*(Math.PI/2+.06)));
    g.add(light,new PlaneGeometry(.121,.038),0xf08b31,[.892*s,.635,-2.286],orient(Y,s*(Math.PI/2-.06)));
  }
}
