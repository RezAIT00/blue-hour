import { CatmullRomCurve3, CylinderGeometry, LatheGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { Paint } from './shop';

const iron=0x3a3832, black=0x181817, tin=0x96917f, rim=0xae8856;

// The hanger, not the tank, is the origin. Measured body 300 x 150 mm,
// 120 mm clearance to the hook. Keep the hook on the iron arm during swing.
export function spun(profile:number[][],n=20) {
  return new LatheGeometry(profile.map(([r,y])=>new Vector2(r,y)),n);
}
function wire(path:number[][],r:number,stations=10,sides=6) {
  return new TubeGeometry(new CatmullRomCurve3(path.map(([x,y,z])=>new Vector3(x,y,z))),stations,r,sides);
}
export function hook() {
  const p=new Paint();
  // Foot reaches back into the stone reveal. Two slotted bolts and a wrought knee.
  p.box(iron,0,.014,-.092,.093,.214,.23,.008);
  p.box(black,0,.014,.019,.083,.203,.018,.005);
  for (const y of [-.062,.093]) {
    p.add(new CylinderGeometry(.013,.015,.015,8).rotateX(Math.PI/2).translate(0,y,.032),rim);
    p.box(black,0,y,.0396,.018,.002,.001);
  }
  p.box(iron,0,.051,.322,.029,.032,.601,.005);
  p.box(tin,0,.067,.322,.021,.003,.597);
  p.add(wire([[0,-.036,.026],[0,-.022,.115],[0,.019,.221],[0,.033,.32]],.008,8),iron);
  for (const z of [.056,.54]) p.box(rim,0,.051,z,.033,.037,.017,.003);
  p.add(wire([[0,.051,.584],[0,.034,.598],[0,.005,.583],[0,-.004,.599],
    [0,.004,.615],[0,.019,.613]],.0053,12),iron);
  p.add(new CylinderGeometry(.024,.024,.014,10).rotateX(Math.PI/2).translate(0,.051,.625),rim);
  return p.end();
}
export function lanternMetal(kind=0) {
  // Different generations of the same size of lantern. A short bail, an
  // upright hoop or a pinched shoulder can all hang from this one hook.
  const p=new Paint(), lacquer=[0xa5341f,0x254b47,0xad7326,0x344059][kind];
  const grip=[0x752c1a,0x18342d,0x7c471d,0x212b37][kind];
  const shoulder=[.088,.078,.092,.086][kind], turn=[3.8,-4,2.88,-3.1][kind];
  const vents=[10,8,12,9][kind];
  p.add(spun([[0,-.418],[.059,-.418],[.069,-.42],[.074,-.419],[.075,-.416],[.075,-.412],
    [.073,-.409],[.071,-.407],[.069,-.401],[.067,-.393],[.067,-.376],[.066,-.369],
    [.063,-.362],[.054,-.355],[.033,-.349],[.031,-.345],[0,-.345]],36),grip);
  p.add(spun([[.071,-.412],[.076,-.412],[.076,-.408],[.071,-.407]]),rim);
  p.add(spun([[.029,-.351],[.036,-.349],[.038,-.346],[.037,-.34],[.043,-.338],
    [.045,-.336],[.045,-.332],[.042,-.33],[.031,-.329]]),iron);
  // Crimped vent hood, shadow behind the vents and turned rain cap.
  p.add(spun([[.036,-.204],[.045,-.202],[.046,-.195],[.052,-.194],[.053,-.19],
    [.053,-.185],[.05,-.183],[.04,-.18],[.039,-.165],[.037,-.164],[.037,-.15],[.028,-.147]]),lacquer);
  p.add(spun([[.047,-.194],[.054,-.193],[.054,-.19],[.048,-.189]]),rim);
  p.add(spun([[.033,-.15],[.033,-.128],[.027,-.126]]),black);
  for (let i=0;i<vents;i++) {
    const a=Math.PI*2*i/vents;
    p.add(new CylinderGeometry(.003,.003,.019,5).translate(0,-.14,.034).rotateY(a),tin);
    p.add(new CylinderGeometry(.004,.004,.002,7).rotateX(Math.PI/2).translate(0,-.157,.037).rotateY(a),iron);
  }
  p.add(spun([[.029,-.134],[.042,-.133],[.045,-.132],[.045,-.129],[.041,-.127],
    [.035,-.126],[.03,-.123],[.02,-.123],[.018,-.12],[0,-.12]]),iron);
  p.add(spun([[.04,-.133],[.0456,-.132],[.0456,-.13],[.04,-.13]]),tin);
  // The folded handle passes through the two pivot washers.
  for (const s of [-1,1]) {
    p.add(wire([[s*.057,-.365,0],[s*.074,-.354,0],[s*.079,-.332,0],[s*.071,-.212,0],
      [s*.066,-.178,0],[s*.057,-.169,0],[s*.034,-.168,0]],.009,14,8),lacquer);
    p.add(new CylinderGeometry(.009,.011,.022,18).rotateX(Math.PI/2).translate(s*.067,-.176,.003),rim);
    p.add(new TorusGeometry(.012,.0023,6,20).translate(s*.067,-.176,.011),iron);
    p.box(black,s*.067,-.176,.0142,.012,.0014,.0008);
    p.add(wire([[s*.073,-.183,.01],[s*.078,-.16,.012],[s*shoulder,-.091,.01],
      [s*(shoulder-.024),kind===2?-.026:-.04,.005],[s*.024,-.018,0],[s*.011,-.002,0],[0,0,0]],.0026,27,7),tin);
    // Two helical guard wires stop a knock before it reaches the glass.
    const line=[];
    for (let i=0;i<=14;i++) {
      const t=i/14, a=(t-.5)*turn, r=.048+.013*Math.sin(Math.PI*t);
      line.push([s*r*Math.sin(a),-.333+.137*t,s*r*Math.cos(a)]);
    }
    p.add(wire(line,.0019,26,5),tin);
  }
  if (kind===1 || kind===3) {
    const y=kind===1?-.256:-.288;
    p.add(new TorusGeometry(.062,.0021,5,28).rotateX(Math.PI/2).translate(0,y,0),rim);
  }
  if (kind>=2) p.add(spun([[.066,-.389],[.068,-.388],[.068,-.383],[.066,-.382]]),tin);
  // Knurled filler cap. The grooves sit perpendicular to its tipped axis.
  for(let j=0;j<23;j++) {
    const a=Math.PI*2*j/23;
    p.add(new CylinderGeometry(.00135,.00143,.008,5)
      .translate(.015*Math.sin(a),0,.015*Math.cos(a)).rotateX(.8).translate(-.026,-.349,.055),rim);
  }
  p.add(new CylinderGeometry(.014,.017,.017,20).rotateX(.8).translate(-.026,-.357,.047),rim);
  p.add(new CylinderGeometry(.015,.015,.008,24).rotateX(.8).translate(-.026,-.349,.055),iron);
  p.add(new TorusGeometry(.009,.0023,5,12).translate(.018,-.357,.058),rim);
  p.add(new CylinderGeometry(.003,.003,.031,6).rotateX(Math.PI/2).translate(.018,-.363,.049),rim);
  // Smoke blackens the inside of the chimney, the underside of its rolled
  // lip and the faces of the two metal guards closest to the burner.
  const g=p.end(), pos=g.getAttribute('position'), tint=g.getAttribute('color');
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
    const chimney=Math.exp(-(((y+.194)/.021)**2));
    const side=Math.max(0,1-90*Math.abs(Math.hypot(x,z)-.064))*Math.exp(-(((y+.26)/.075)**4));
    const burn=1-.66*Math.max(chimney,side);
    tint.setXYZ(i,tint.getX(i)*burn,tint.getY(i)*burn,tint.getZ(i)*burn);
  }
  return g;
}
export function diffuser() {
  const shape=spun([[.032,-.333],[.04,-.329],[.047,-.321],[.052,-.311],[.055,-.297],[.055,-.28],
    [.053,-.267],[.049,-.243],[.044,-.22],[.04,-.211],[.038,-.202],[.038,-.199]],36);
  const v=shape.getAttribute('position'),uv=shape.getAttribute('uv');
  for(let i=0;i<v.count;i++) uv.setY(i,(v.getY(i)+.333)/.134);
  return shape;
}
