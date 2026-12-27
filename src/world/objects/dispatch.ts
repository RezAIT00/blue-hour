import { BufferGeometry, DataTexture, Float32BufferAttribute, LinearFilter, ShapeUtils, Vector2 } from 'three';

// A porter's check, in mm. Cast the numerals separately on each side,
// including the narrow break in the eight. Only the eye goes through.
export const dispatchWidth=.30;
type Loop=Vector2[];
function loop(points:number[][],hole=true):Loop {
  const out=points.map(([x,y])=>new Vector2(x,y));
  if (ShapeUtils.isClockWise(out)!==hole) out.reverse();
  return out;
}
function edge(inset:number,steps=24) {
  const r=150-inset, end=220-inset;
  const chamfer=39-(2-Math.SQRT2)*inset;
  const pts=[[-r+chamfer,-end],[r-chamfer,-end],[r,-end+chamfer]];
  for (let i=0;i<=steps;i++) pts.push([r*Math.cos(Math.PI*i/steps),70+r*Math.sin(Math.PI*i/steps)]);
  pts.push([-r,-end+chamfer]);
  return loop(pts,false);
}
function strap(steps=8) {
  const pts=[];
  for(const s of [1,-1]) for (let j=0;j<=steps;j++) {
    const a=(j/steps-.5)*Math.PI;
    pts.push([s*(50+17*Math.cos(a)),128+s*17*Math.sin(a)]);
  }
  return loop(pts);
}
function one() {
  // The long slanted flag distinguishes 1 from a capital I on approach.
  return loop([[-110,10],[-66,47],[-42,47],[-42,-116],[-19,-119],[-19,-147],
    [-107,-147],[-107,-119],[-78,-116],[-78,-14],[-95,-27]]);
}
function eight(s:number) {
  const half=[[5,48],[28,43],[44,27],[51,6],[48,-25],[36,-43],
    [49,-59],[54,-87],[50,-120],[34,-140],[5,-148],[5,-121],[19,-116],
    [24,-101],[23,-76],[17,-63],[5,-60],[5,-33],[18,-27],[21,-11],
    [20,7],[15,18],[5,21]];
  return loop(half.map(([x,y])=>[51+s*x,y]));
}
function outward(contour:Loop) {
  return contour.map((v,i)=>{
    const a=contour[(i+contour.length-1)%contour.length], b=contour[(i+1)%contour.length];
    return new Vector2(v.y-a.y,a.x-v.x).normalize().add(new Vector2(b.y-v.y,v.x-b.x).normalize()).normalize();
  });
}

/** Linearly blend three finishes across the roll. Bare brass on the
 * polished edge, satin on the shoulder, more oxide on the scuffed field. */
export function polish() {
  const tex=new DataTexture(new Uint8Array([
    255,45,255,255,
    255,110,236,255,
    255,140,176,255,
  ]),3,1);
  tex.magFilter=tex.minFilter=LinearFilter;
  tex.needsUpdate=true;
  return tex;
}
export function dispatch(mirror=false) {
  const position:number[]=[], normal:number[]=[], color:number[]=[], uv:number[]=[], index:number[]=[];
  const slots=[strap(mirror?2:5)];
  function ring(contour:Loop,z:number,tilt:number,back:boolean,finish:number,patina=0) {
    const first=position.length/3, normals=outward(contour);
    const lateral=Math.sin(tilt*Math.PI/180), vertical=Math.cos(tilt*Math.PI/180);
    for(let i=0;i<contour.length;i++) {
      const p=contour[i],n=normals[i];
      position.push(p.x*.001,p.y*.001,z*.001);
      // Crown the brass optically, about 19 degrees on either axis at
      // the rim. A reflection of a dark shop travels across the field.
      if(tilt===0&&!mirror){
        const x=p.x*.35/150,y=p.y*.35/220,length=Math.sqrt(x*x+y*y+1);
        normal.push(x/length,y/length,(back?-1:1)/length);
      }else normal.push(n.x*lateral,n.y*lateral,(back?-1:1)*vertical);
      uv.push((1.5+finish)/3,.5);
      const dirt=patina*(.53+.47*Math.sin(p.x*.126+p.y*.043)**2);
      const base=1-.8*Math.max(0,patina-.75);
      color.push(base*(1-.46*dirt),base*Math.max(.035,1-.61*dirt),base*Math.max(.027,1-.72*dirt));
    }
    return first;
  }
  function join(a:number,b:number,n:number,flip=false) {
    for(let i=0;i<n;i++) {
      const j=(i+1)%n;
      if(flip)index.push(a+i,b+j,a+j,a+i,b+i,b+j);
      else index.push(a+i,a+j,b+j,a+i,b+j,b+i);
    }
  }
  // The roll into a 12 x 12 bevel and the shoulder of the 25 mm raised rim.
  // Inset, height from centre, outward tilt, finish (-1 polished to +1
  // scuffed) and patina. Roll the normals through the lamp reflection.
  const profile=mirror?[[0,5,90,0,0],[12,17.5,0,0,0],[25,12,0,1,.4]]:[
    [0,4.75,86,.19,.81],[1.3,6.8,56,-.3,.15],[10.7,16.2,33,-.45,.04],
    [12.9,17.5,13,-.31,.07],[20.4,17.5,-26,0,.08],[24.6,12.42,-57,.3,.22],[26.1,12,0,1,0]];
  const sides=profile.map(s=>edge(s[0],mirror?7:16));
  const field=sides[sides.length-1];
  const rimBase:number[]=[], cuts:number[][]=[];
  for (const back of [false,true]) {
    const s=back?-1:1;
    let previous=0;
    for (let i=0;i<profile.length;i++) {
      const [,z,tilt,finish,tarnish]=profile[i];
      const at=ring(sides[i],s*z,tilt,back,finish,tarnish);
      if(i)join(previous,at,sides[i].length,back);
      else rimBase.push(at);
      previous=at;
    }
    // Meet the numbers at the field. Keep both faces watertight, using
    // a single sloping step on the side of each raised numeral.
    // Look at either face from outside the tag. Rotate the inscription
    // with its own face, preserving the winding of every boundary.
    function stamp(points:Loop) {
      if(back) {
        for(const pt of points)pt.x=-pt.x;
        points.reverse();
      }
      return points;
    }
    const digits=mirror?[]:[one(),eight(1),eight(-1)].map(stamp);
    const face=ShapeUtils.triangulateShape(field,[...slots,...digits]);
    const holes=slots.map(h=>ring(h,s*12,0,back,1,.15));
    const feet=digits.map(h=>ring(h,s*12,0,back,1,.18));
    for (const [a,b,c] of face) index.push(previous+a,previous+(back?c:b),previous+(back?b:c));
    for(const [i,outline] of digits.entries()){
      const inward=outward(outline);
      const section=(distance:number)=>outline.map((q,j)=>q.clone().addScaledVector(inward[j],distance));
      const bevel=ring(section(.55),s*14.93,-53,back,.15,.36);
      const flat=section(2.36);
      const head=ring(flat,s*16.63,0,back,.84,1.39);
      join(feet[i],bevel,outline.length,!back);
      join(bevel,head,outline.length,!back);
      for(const [a,b,c] of ShapeUtils.triangulateShape(flat,[]))
        index.push(head+a,head+(back?c:b),head+(back?b:c));
    }
    if(mirror) {
      // The reflection needs the dark footprint of both figures. Spend
      // the strap bevel and two rim segments here instead of another draw.
      const print=(outline:Loop,counters:Loop[])=>{
        const start=ring(stamp(outline),s*16.63,0,back,.84,1.39);
        for(const h of counters)ring(stamp(h),s*16.63,0,back,.84,1.39);
        for(const [a,b,c] of ShapeUtils.triangulateShape(outline,counters))
          index.push(start+a,start+(back?c:b),start+(back?b:c));
      };
      print(one(),[]);
      print(loop([[15,47],[87,47],[103,23],[88,-43],[106,-66],
        [106,-125],[84,-147],[17,-147],[-3,-125],[-3,-67],[14,-43],[3,23]],false),[loop([[32,18],[70,18],[70,-29],[32,-29]]),
        loop([[28,-60],[74,-60],[74,-117],[28,-117]])]);
      cuts.push(holes);
      continue;
    }
    cuts.push(slots.map((h,i)=>{
      const ns=outward(h);
      const wall=h.map((v,j)=>v.clone().addScaledVector(ns[j],1.5));
      const base=ring(wall,s*10.5,90,back,.1,.22);
      join(base,holes[i],h.length,back);
      return base;
    }));
  }
  join(rimBase[1],rimBase[0],sides[0].length);
  for(let i=0;i<slots.length;i++) join(cuts[1][i],cuts[0][i],slots[i].length);
  const g=new BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position',new Float32BufferAttribute(position,3));
  g.setAttribute('normal',new Float32BufferAttribute(normal,3));
  g.setAttribute('color',new Float32BufferAttribute(color,3));
  g.setAttribute('uv',new Float32BufferAttribute(uv,2));
  if (!mirror) g.userData['coarse']=dispatch(true);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
