// Clamp-hung work-zone traffic head. The upper aspect has individual
// emitters under a coloured, ribbed optic. Folded visors need both skins.
import { signs } from './geometry.mjs';
import { line,skin } from './coach.mjs';
const b='head_steel', lamp='head_emitter';
const black=0x1f2122,iron=0x3f4446,seal=0x191b1a,paint=0xe59622,brass=0xa56620,zinc=0x9c9382;
export function signal(g) {
  const box=(col,pos,size,round=0)=>g.box(b,col,pos,size,null,round);
  const pin=(col,p,q,r,n=9,end=r,open=false)=>g.rod(b,col,p,q,r,n,end,open);
  // The rib behind the lamp doors carries the stem. A screwed union lets
  // the head face the approaching traffic independently of the cable angle.
  box(0x6d5428,[0,.005,-.136],[.137,1.139,.117],.018);
  for(const y of [-.37,0,.37]){
    box(0xc57b20,[0,y,-.046],[.411,.364,.273],.036);
    box(black,[0,y,.083],[.403,.355,.028],.014);
    box(paint,[0,y,.099],[.412,.361,.031],.016);
    for(const s of signs){
      for(const yc of [-.113,.113]){
        const yy=y+yc;
        pin(brass,[s*.207,yy-.047,.081],[s*.207,yy+.047,.081],.019,9);
        pin(zinc,[s*.207,yy-.053,.081],[s*.207,yy-.047,.081],.013,6);
        pin(zinc,[s*.183,yy,.115],[s*.183,yy,.123],.009,6);
      }
      box(brass,[s*.207,y,-.051],[.016,.04,.202],.007);
    }
    const ring=(radius,depth,n=28)=>line(n,t=>[radius*Math.cos(2*Math.PI*t),y+radius*Math.sin(2*Math.PI*t),depth]);
    skin(g,b,brass,[ring(.173,.112),ring(.169,.132),ring(.164,.137),ring(.152,.137)]);
    skin(g,b,seal,[ring(.155,.128),ring(.153,.147),ring(.147,.155),ring(.137,.152)]);
    const red=y>0;
    const glass=red?lamp:b, color=red?0xbe1409:y===0?0x462e16:0x102e2b;
    const dome=r=>.154+.016*(1-(r/.138)**2);
    skin(g,glass,color,[.14,.135,.119,.089,.048,.001].map(r=>ring(r,dome(r))),false,(p,n,c)=>{
      if(red)c.multiplyScalar(.72+.11*Math.cos(p.x*43));
    });
    // Individual diode cups on a hexagonal pitch. Amber and green chambers are unpowered.
    for(let row=-6;row<=6;row++) for(let j=-6;j<=6;j++){
      const x=(j+.5*(row&1))*.021,dy=row*.01819,r=Math.hypot(x,dy);
      if(r>.125)continue;
      const z=dome(r)+.0017,k=red?lamp:b;
      const samples=line(6,t=>[x+.0077*Math.cos(t*2*Math.PI),y+dy+.0077*Math.sin(t*2*Math.PI),z]);
      // Build six cup facets around a common centre.
      skin(g,k,red?0xff200e:y===0?0x291f13:0x16201e,[samples,samples.map(()=>[x,y+dy,z+.0022])]);
    }
    const arc=(r,z,shorten)=>line(20,t=>{
      const a=t*Math.PI;
      return [r*Math.cos(a),y+r*Math.sin(a),z-shorten*(1-Math.sin(a))**2];
    });
    skin(g,b,black,[arc(.154,.136,0),arc(.157,.302,.039),arc(.16,.319,.044)],true);
    skin(g,b,paint,[arc(.163,.128,0),arc(.165,.301,.039),arc(.165,.321,.044)]);
    skin(g,b,brass,[arc(.165,.321,.044),arc(.16,.319,.044)]);
  }
  for(const side of signs) {
    const y=side*.561;
    box(iron,[0,y,-.012],[.413,.041,.264],.008);
    // Small clearance lamps in steel guards on the actual upper and lower edges.
    for(const x of [-.143,.143]){
      box(black,[x,y,.121],[.114,.037,.032],.006);
      g.box(lamp,0xffd8a3,[x,y,.139],[.093,.021,.009],null,.003);
      for(const dx of signs)pin(zinc,[x+.05*dx,y,.131],[x+.05*dx,y,.14],.004,6);
    }
  }
  pin(iron,[0,.572,0],[0,.926,0],.041,14);
  for(const y of [.598,.663,.822,.878])pin(y===.598?brass:zinc,[0,y-.017,0],[0,y+.017,0],.058,8);
  box(black,[0,.926,0],[.247,.088,.109],.012);
  for(const x of [-.091,.091])pin(zinc,[x,.927,.047],[x,.927,.062],.018,6);
  // The span is fitted to the surveyed corner piers at installation.
  g.box('anchor_steel',iron,[0,0,0],[.165,.374,.316],null,.016);
  for(const y of signs)for(const z of signs)
    g.rod('anchor_steel',zinc,[-.08,y*.106,z*.102],[-.096,y*.106,z*.102],.019,6);
}

// Proxy geometry shares the dequantisation frame of the full heads and
// ledgers, so the instance matrix remains valid in the road reflection.
export function distantSignal(g) {
  const metal='head_steel', light='head_emitter';
  g.box(metal,0xb56d1a,[0,0,-.032],[.415,1.162,.277]);
  for(const y of [-.37,0,.37]){
    g.rod(metal,black,[0,y,.097],[0,y,.142],.157,14);
    g.rod(y>0?light:metal,y>0?0xf1190b:0x181919,[0,y,.139],[0,y,.164],.137,14);
    const arc=(r,z,trim=0)=>line(10,t=>{
      const a=t*Math.PI;
      return [r*Math.cos(a),y+r*Math.sin(a),z-trim*(1-Math.sin(a))**2];
    });
    skin(g,metal,black,[arc(.154,.138),arc(.159,.314,.044)],true);
    skin(g,metal,paint,[arc(.163,.093),arc(.165,.32,.044)]);
  }
  g.box(metal,iron,[0,.758,0],[.083,.376,.07]);
  g.box(metal,black,[0,.926,0],[.247,.088,.109]);
  for(const s of signs)for(const x of [-.143,.143])
    g.box(light,0xffd8a3,[x,s*.561,.139],[.093,.021,.009]);
}
